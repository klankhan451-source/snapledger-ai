import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { loadFirebaseConfig } from './config.ts';

let initialized = false;

function getAdminAuth() {
  if (!initialized) {
    const config = loadFirebaseConfig();
    if (!config.projectId || config.projectId === 'remixed-project-id') {
      throw new Error('Firebase project is not configured yet.');
    }
    const app = getApps().length > 0 ? getApp() : initializeApp({ projectId: config.projectId });
    initialized = true;
    return getAuth(app);
  }
  return getAuth(getApp());
}

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Invalid user token.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    console.error('Firebase token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}
