import React, { useMemo, useState } from 'react';
import { Car, Loader2, Plus, Trash2 } from 'lucide-react';
import { createMileageTrip, deleteMileageTrip } from '../services/firestoreService';
import { getIrsMileageRate, IRS_RATE_LABEL_2026, type MileageTrip, type UserProfile } from '../types/ledger';
import { formatMoney } from '../utils/exportUtils';

interface MileageScreenProps {
  uid: string;
  profile: UserProfile;
  mileageTrips: MileageTrip[];
}

export const MileageScreen: React.FC<MileageScreenProps> = ({
  uid,
  profile,
  mileageTrips,
}) => {
  const defaultRate = getIrsMileageRate(new Date().toISOString().slice(0, 10));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [miles, setMiles] = useState('');
  const [purpose, setPurpose] = useState('');
  const [ratePerMile, setRatePerMile] = useState<number>(defaultRate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalMiles = useMemo(
    () => mileageTrips.reduce((sum, t) => sum + (t.miles || 0), 0),
    [mileageTrips]
  );

  const totalDeductible = useMemo(
    () => mileageTrips.reduce((sum, t) => sum + (t.deductibleAmount || 0), 0),
    [mileageTrips]
  );

  const handleAddTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedMiles = Number(miles);
    if (!Number.isFinite(parsedMiles) || parsedMiles <= 0) {
      setError('Please enter a valid number of miles greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await createMileageTrip(uid, {
        date,
        fromLocation,
        toLocation,
        miles: parsedMiles,
        purpose,
        ratePerMile,
      });
      setFromLocation('');
      setToLocation('');
      setMiles('');
      setPurpose('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save trip.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Business Mileage Log
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manual trip log using IRS standard mileage rate (${defaultRate.toFixed(3)}/mi default for {profile.taxYear})
          </p>
        </div>

        <div className="flex items-center gap-6 rounded-xl border border-slate-200 bg-white px-5 py-3">
          <div>
            <span className="text-[11px] text-slate-500 block">Total Miles</span>
            <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
              {totalMiles.toFixed(1)} mi
            </span>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <span className="text-[11px] text-slate-500 block">Est. Deductible</span>
            <span className="font-mono tabular-nums text-lg font-bold text-emerald-700">
              {formatMoney(totalDeductible, profile.currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Add Trip Form */}
      <form
        onSubmit={(e) => void handleAddTrip(e)}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Log a Business Trip</h2><p className="text-xs text-slate-500">{IRS_RATE_LABEL_2026}</p>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => { setDate(e.target.value); setRatePerMile(getIrsMileageRate(e.target.value)); }}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">From</label>
            <input
              type="text"
              required
              placeholder="Home office"
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">To</label>
            <input
              type="text"
              required
              placeholder="Client site"
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Miles</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              required
              placeholder="14.5"
              value={miles}
              onChange={(e) => setMiles(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Rate / mi</label>
            <input
              type="number"
              step="0.005"
              min="0"
              value={ratePerMile}
              onChange={(e) => setRatePerMile(Number(e.target.value) || 0)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Purpose</label>
            <input
              type="text"
              required
              placeholder="Client delivery"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500">
            Estimated trip deduction:{' '}
            <strong className="font-mono tabular-nums text-emerald-700">
              {formatMoney((Number(miles) || 0) * ratePerMile, profile.currency)}
            </strong>
          </span>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            Log Trip
          </button>
        </div>
      </form>

      {/* Trips List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {mileageTrips.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Car className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">No mileage trips logged yet</p>
            <p className="text-xs text-slate-500">
              Record client visits, supply runs, and delivery routes above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4 text-right">Miles</th>
                  <th className="py-3 px-4 text-right">Deductible</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {mileageTrips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {trip.date}
                    </td>
                    <td className="py-3 px-4 text-slate-900">
                      <span className="font-medium">{trip.fromLocation}</span>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <span className="font-medium">{trip.toLocation}</span>
                      {trip.isSample && (
                        <span className="ml-2 text-[11px] text-slate-400">· Sample</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{trip.purpose}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {trip.miles.toFixed(1)} mi
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {formatMoney(trip.deductibleAmount, profile.currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteMileageTrip(uid, trip.id)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete trip on ${trip.date}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
