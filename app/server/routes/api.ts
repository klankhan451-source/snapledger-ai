import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { requireFirebaseAuth, type AuthenticatedRequest } from '../firebaseAuth.ts';
import { extractReceiptWithGemini } from '../geminiService.ts';
import { checkCanScan, deleteUserUsage, getUserUsage, incrementScanUsage, setUserPlanPro } from '../usageStore.ts';
import { activateCode, claimCode, demoExpiry } from '../license.ts';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const DEMO_SAMPLE_MAP: Record<string, string> = {
  hardware: 'sample_receipt_hardware_1796043989962.jpg',
  fuel: 'sample_receipt_fuel_1796043991075.jpg',
  shipping: 'sample_receipt_shipping_1796043991343.jpg',
};

const apiRouter = Router();

apiRouter.get('/health', (_req, res: Response) => {
  res.json({ ok: true });
});

apiRouter.post('/license/claim', async (req, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await claimCode(body.email, body.claimKey);
    if ('error' in result) {
          res.status(400).json({ error: result.error });
          return;
    }
    res.json({ code: result.code });
});

apiRouter.post('/license/activate', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user?.uid;
    if (!uid) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await activateCode(uid, req.user?.email ?? '', body.code);
    if ('error' in result) {
          res.status(400).json({ error: result.error });
          return;
    }
    const usage = await setUserPlanPro(uid, demoExpiry(body.code));
    res.json({ ok: true, usage });
});


apiRouter.get('/usage', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const usage = await getUserUsage(uid);
  res.json({ usage });
});

apiRouter.post('/scan-receipt', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const quota = await checkCanScan(uid);
  if (!quota.allowed) {
    res.status(402).json({
      error: 'Free plan scan limit reached (5 of 5 scans used).',
      code: 'FREE_SCAN_LIMIT_REACHED',
      usage: quota.usage,
    });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid request payload.' });
    return;
  }

  const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
  const profileType = typeof body.profileType === 'string' ? body.profileType.trim() : undefined;
  const defaultCurrency = typeof body.defaultCurrency === 'string' ? body.defaultCurrency.trim() : undefined;

  if (!base64Data || !ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({ error: 'Unsupported file type. Upload a JPEG, PNG, WebP image, or PDF invoice.' });
    return;
  }

  // Approximate decoded bytes <= 6 MB
  if (base64Data.length > 8_500_000) {
    res.status(413).json({ error: 'File exceeds maximum 6 MB upload limit.' });
    return;
  }

  try {
    const extracted = await extractReceiptWithGemini({
      base64Data,
      mimeType,
      profileType,
      defaultCurrency,
    });
    const updatedUsage = await incrementScanUsage(uid);
    res.json({ extracted, usage: updatedUsage });
  } catch (err) {
    console.error('Receipt scan failed:', err);
    const message = err instanceof Error ? err.message : 'Unable to process receipt.';
    res.status(500).json({ error: `Receipt extraction failed: ${message}` });
  }
});

apiRouter.post('/demo-extract', async (req, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const sampleId = typeof body?.sampleId === 'string' ? body.sampleId : '';
  const filename = DEMO_SAMPLE_MAP[sampleId];

  if (!filename) {
    res.status(400).json({ error: 'Invalid sample receipt selection.' });
    return;
  }

  const imageDirs = [path.resolve(process.cwd(), 'src', 'assets', 'images'), path.resolve(process.cwd(), 'app', 'src', 'assets', 'images'), path.resolve(process.cwd(), '..', 'src', 'assets', 'images')]; const imageDir = imageDirs.find((d) => fs.existsSync(path.join(d, filename))) ?? imageDirs[0];
  const resolvedPath = path.resolve(imageDir, filename);
  if (!resolvedPath.startsWith(imageDir + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Sample receipt image unavailable.' });
    return;
  }

  try {
    const base64Data = fs.readFileSync(resolvedPath).toString('base64');
    const extracted = await extractReceiptWithGemini({
      base64Data,
      mimeType: 'image/jpeg',
      profileType: sampleId === 'fuel' ? 'gig_driver' : sampleId === 'shipping' ? 'ecommerce_seller' : 'contractor',
      defaultCurrency: 'USD',
    });
    res.json({ extracted });
  } catch (err) {
    console.error('Demo extraction failed:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Demo extraction failed.',
    });
  }
});

apiRouter.delete('/account/data', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.user?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  await deleteUserUsage(uid);
  res.json({ deleted: true });
});

export default apiRouter;
