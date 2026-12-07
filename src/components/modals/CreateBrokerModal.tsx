import React, { useState } from 'react';
import { X, Building2 } from 'lucide-react';
import { Master } from '../../types';

interface CreateBrokerModalProps {
  isOpen: boolean;
  onClose: () => void;
  masters: Master[];
  onSubmit: (data: any) => Promise<void>;
}

export const CreateBrokerModal: React.FC<CreateBrokerModalProps> = ({
  isOpen,
  onClose,
  masters,
  onSubmit
}) => {
  const [masterId, setMasterId] = useState(masters[0]?.id || '');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [commissionShare, setCommissionShare] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password && password.trim().length > 0 && password.trim().length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setLoading(true);
    const activeMasterId = masterId || masters[0]?.id || '';
    const selectedMaster = masters.find(m => m.id === activeMasterId || m.name === activeMasterId);
    const masterName = selectedMaster?.name || (masters[0]?.name || '');
    try {
      await onSubmit({
        master_id: activeMasterId,
        masterId: activeMasterId,
        master_name: masterName,
        masterName: masterName,
        parentMaster: masterName,
        master: masterName,
        name: name.trim(),
        code: code.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password: password.trim() || 'Password@123',
        commissionShare: commissionShare || '15%',
        commission: commissionShare || '15%'
      });
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to create Broker. Please check input and permissions.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-[#0e1629] border border-[#1b2b4e] rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#18243e] sticky top-0 bg-[#0e1629] z-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
              <Building2 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Create New Broker</h3>
              <p className="text-xs text-slate-400">Assigned under Master hierarchy downline</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#152340] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
              <X size={14} />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
          <div>
            <label className="block font-medium text-slate-300 mb-1.5">Parent Master</label>
            <select
              value={masterId}
              onChange={e => setMasterId(e.target.value)}
              className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
              required
            >
              {masters.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.code}) — {m.tenant_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Broker Name</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Vikas Shah"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Broker Code</label>
              <input
                type="text"
                value={code}
                onChange={e => setCode(e.target.value)}
                placeholder="e.g. BRK-105"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="broker@domain.com"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+91 98000 00000"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Initial Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password@123 (Default)"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-300 mb-1.5">Commission Share / Markup</label>
              <input
                type="text"
                value={commissionShare}
                onChange={e => setCommissionShare(e.target.value)}
                placeholder="e.g. 15% or ₹30,000"
                className="w-full px-3 py-2 bg-[#121c33] border border-[#1e2f52] rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#18243e] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#131f38] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-lg bg-[#2563eb] hover:bg-blue-600 font-semibold text-white transition-colors shadow-md shadow-blue-500/20 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Broker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
