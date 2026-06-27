import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertOctagon, Info, AlertTriangle, CheckCircle, Clock, LogIn, CreditCard, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getPunchHistoryRequest, getRechargeHistoryRequest } from '../lib/api';

const Logs = () => {
  const { logs, user, fetchAnalyticsLogs } = useApp();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const view = queryParams.get('view') || 'MIXED';

  const [filter, setFilter] = useState('ALL');
  const [cardIdFilter, setCardIdFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('MONTHLY');
  const [punchHistory, setPunchHistory] = useState(null);
  const [rechargeHistory, setRechargeHistory] = useState(null);
  const [punchError, setPunchError] = useState('');
  const [rechargeError, setRechargeError] = useState('');

  const visibleLogs = logs;

  const getEntryTimestamp = (entry) =>
    entry?.timestamp ??
    entry?.created_at ??
    entry?.createdAt ??
    entry?.updated_at ??
    entry?.updatedAt ??
    entry?.time ??
    entry?.date ??
    entry?.login_at ??
    entry?.loginAt ??
    entry?.login_time ??
    entry?.punched_at ??
    entry?.punchedAt ??
    entry?.recharged_at ??
    entry?.rechargedAt ??
    entry?.issue_date ??
    entry?.issued_at ??
    entry?.issuedAt ??
    null;

  const parseEntryTimestamp = (value) => {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value === 'number') {
      const normalizedValue = value < 1000000000000 ? value * 1000 : value;
      const date = new Date(normalizedValue);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const trimmedValue = String(value).trim();
    if (!trimmedValue) return null;
    if (/^\d+$/.test(trimmedValue)) return parseEntryTimestamp(Number(trimmedValue));
    const date = new Date(trimmedValue);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const formatTimestamp = (value) => {
    const date = parseEntryTimestamp(value);
    if (!date) return value ? String(value) : '-';
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const sortNewestFirst = (entries) =>
    [...entries].sort((a, b) => {
      const aTime = parseEntryTimestamp(getEntryTimestamp(a))?.getTime() ?? 0;
      const bTime = parseEntryTimestamp(getEntryTimestamp(b))?.getTime() ?? 0;
      return bTime - aTime;
    });

  const punchEntries = Array.isArray(punchHistory)
    ? punchHistory
    : Array.isArray(punchHistory?.history)
      ? punchHistory.history
      : Array.isArray(punchHistory?.data)
        ? punchHistory.data
        : Array.isArray(punchHistory?.punch_history)
          ? punchHistory.punch_history
          : Array.isArray(punchHistory?.punches)
            ? punchHistory.punches
            : [];

  const rechargeEntries = Array.isArray(rechargeHistory)
    ? rechargeHistory
    : Array.isArray(rechargeHistory?.history)
      ? rechargeHistory.history
      : Array.isArray(rechargeHistory?.data)
        ? rechargeHistory.data
        : Array.isArray(rechargeHistory?.recharge_history)
          ? rechargeHistory.recharge_history
          : Array.isArray(rechargeHistory?.recharges)
            ? rechargeHistory.recharges
            : [];

  const isWithinRange = (value) => {
    if (timeFilter === 'ALL') return true;
    if (!value) return true;
    const parsed = parseEntryTimestamp(value);
    if (!parsed) return true;
    const now = new Date();
    const diffMs = now.getTime() - parsed.getTime();

    if (timeFilter === 'HOURLY') return diffMs <= 60 * 60 * 1000;
    if (timeFilter === 'DAILY') return diffMs <= 24 * 60 * 60 * 1000;
    if (timeFilter === 'WEEKLY') return diffMs <= 7 * 24 * 60 * 60 * 1000;
    if (timeFilter === 'MONTHLY') return diffMs <= 30 * 24 * 60 * 60 * 1000;
    if (timeFilter === 'YEARLY') return diffMs <= 365 * 24 * 60 * 60 * 1000;
    return true;
  };

  const getEntryTime = (entry) => getEntryTimestamp(entry) || '-';
  const getMachineValue = (entry) => entry.machine_id || entry.machineId || entry.machine_name || entry.machineName || '-';
  const getRechargeAmountValue = (entry) => entry.amount || entry.recharge_amount || entry.paid_amount || 0;
  const getTokensIssuedValue = (entry) => entry.tokens_issued || entry.token_balance || entry.credited_tokens || entry.final_balance || entry.balance_added || '-';
  const getPunchTokenValue = (entry) => entry.cost_at_time ?? entry.cost_per_play ?? entry.token_cost ?? entry.amount ?? entry.cost ?? '-';

  useEffect(() => {
    const loadPunchHistory = async () => {
      try {
        setPunchError('');
        const result = await getPunchHistoryRequest(user?.token, {
          limit: 100,
          arcade_id: user?.arcadeId || undefined,
          card_id: cardIdFilter.trim() || undefined
        });
        setPunchHistory(result);
      } catch (error) {
        setPunchError(error.message || 'Unable to load punch history');
      }
    };

    const loadRechargeHistory = async () => {
      try {
        setRechargeError('');
        const result = await getRechargeHistoryRequest(user?.token, {
          limit: 100,
          arcade_id: user?.arcadeId || undefined,
          card_id: cardIdFilter.trim() || undefined
        });
        setRechargeHistory(result);
      } catch (error) {
        setRechargeError(error.message || 'Unable to load recharge history');
      }
    };

    const loadAnalyticsLogs = async () => {
      const periodMap = {
        HOURLY: 'hour',
        DAILY: 'day',
        WEEKLY: 'week',
        MONTHLY: 'month',
        YEARLY: 'year'
      };

      const params = {
        limit: 100,
        arcade_id: user?.arcadeId || undefined
      };
      if (periodMap[timeFilter]) params.period = periodMap[timeFilter];

      await fetchAnalyticsLogs(params);
    };

    if (user?.token) {
      if (view === 'PUNCH') void loadPunchHistory();
      if (view === 'RECHARGE') void loadRechargeHistory();
      if (view === 'LOGIN' || view === 'MIXED') void loadAnalyticsLogs();
    }
  }, [user?.token, user?.arcadeId, view, cardIdFilter, timeFilter, fetchAnalyticsLogs]);

  const filteredLogs = sortNewestFirst(visibleLogs.filter((log) => {
    const matchesType = filter === 'ALL' || log.type === filter;
    const normalizedMessage = String(log.message || '').toLowerCase();
    const normalizedCardId = cardIdFilter.trim().toLowerCase();

    const matchesCardId = !normalizedCardId ||
      [
        log.message,
        log.source,
        log.operator,
        log.card_id,
        log.cardId,
        log.machine_id,
        log.machineId
      ].some((value) => String(value || '').toLowerCase().includes(normalizedCardId));

    const isLoginLog =
      normalizedMessage.includes('login') ||
      normalizedMessage.includes('logged in') ||
      normalizedMessage.includes('login failed') ||
      normalizedMessage.includes('logged out');

    const matchesView =
      (view === 'MIXED' && !isLoginLog) ||
      (view === 'LOGIN' && isLoginLog) ||
      (view === 'RECHARGE' && (
        normalizedMessage.includes('recharge') ||
        normalizedMessage.includes('card registered') ||
        normalizedMessage.includes('bulk recharge') ||
        normalizedMessage.includes('staff recharge')
      ));

    return matchesType && matchesView && matchesCardId && isWithinRange(getEntryTime(log));
  }));

  const filteredPunchEntries = sortNewestFirst(punchEntries.filter((entry) => {
    const normalizedCardId = cardIdFilter.trim().toLowerCase();
    const matchesCardId = !normalizedCardId || [
      entry.card_id,
      entry.cardId,
      entry.machine_id,
      entry.machineId,
      entry.machine_name,
      entry.machineName
    ].some((value) => String(value || '').toLowerCase().includes(normalizedCardId));
    return matchesCardId && isWithinRange(getEntryTime(entry));
  }));

  const filteredRechargeEntries = sortNewestFirst(rechargeEntries.filter((entry) => {
    const normalizedCardId = cardIdFilter.trim().toLowerCase();
    const matchesCardId = !normalizedCardId || [
      entry.card_id,
      entry.cardId,
      entry.machine_id,
      entry.machineId,
      entry.machine_name,
      entry.machineName
    ].some((value) => String(value || '').toLowerCase().includes(normalizedCardId));
    return matchesCardId && isWithinRange(getEntryTime(entry));
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            {view === 'PUNCH' && <><Clock className="text-blue-600" /> Punch History</>}
            {view === 'LOGIN' && <><LogIn className="text-indigo-600" /> System Login Logs</>}
            {view === 'RECHARGE' && <><CreditCard className="text-green-600" /> Recharge History</>}
            {view === 'MIXED' && <><Layers className="text-gray-600" /> Mixed System Logs</>}
          </h2>
          <p className="text-gray-500">
            {view === 'PUNCH' ? 'History of all machine card punches.' :
             view === 'LOGIN' ? 'Technical logs for system authentication events.' :
             view === 'RECHARGE' ? 'Auditing records for card recharges and registrations.' :
             'Comprehensive technical logs for debugging and auditing.'}
          </p>
        </div>

        {view !== 'PUNCH' && (
          <div className="flex space-x-2">
            <button
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                filter === 'ALL'
                  ? 'bg-gray-800 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('ERROR')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                filter === 'ERROR'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-100 text-red-700 hover:bg-red-200'
              }`}
            >
              Errors
            </button>
            <button
              onClick={() => setFilter('WARNING')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                filter === 'WARNING'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
              }`}
            >
              Warnings
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Card ID / User ID Filter</label>
            <input
              type="text"
              value={cardIdFilter}
              onChange={(e) => setCardIdFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="Filter by Card UID or Name..."
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Time Period</label>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
            >
              <option value="HOURLY">Hourly</option>
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
              <option value="ALL">All</option>
            </select>
          </div>
        </div>
      </div>

      {(view === 'MIXED' || view === 'LOGIN') && (
        <div className="bg-slate-900 rounded-xl shadow-lg overflow-hidden font-mono text-base">
          <div className="p-4 bg-slate-800 border-b border-slate-700 flex justify-between items-center text-gray-400">
            <span>Console Output</span>
            <span className="text-sm">Live Stream</span>
          </div>
          <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
            {filteredLogs.length === 0 ? (
              <div className="text-center text-gray-500 py-8 text-lg">No logs found for this view.</div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="flex items-start space-x-3 border-b border-slate-800 pb-2 last:border-0">
                  <span className="text-gray-500 shrink-0 w-48 text-sm">{formatTimestamp(getEntryTime(log))}</span>
                  <div className="shrink-0">
                    {log.type === 'ERROR' && <AlertOctagon size={18} className="text-red-500" />}
                    {log.type === 'WARNING' && <AlertTriangle size={18} className="text-amber-500" />}
                    {log.type === 'INFO' && <Info size={18} className="text-blue-500" />}
                    {log.type === 'SUCCESS' && <CheckCircle size={18} className="text-green-500" />}
                  </div>
                  <div className="flex-1">
                    <span className={`font-bold mr-2 ${
                      log.type === 'ERROR' ? 'text-red-400' :
                      log.type === 'WARNING' ? 'text-amber-400' :
                      log.type === 'SUCCESS' ? 'text-green-400' :
                      'text-blue-400'
                    }`}>
                      [{log.type}]
                    </span>
                    <span className="text-gray-300">{log.message}</span>
                  </div>
                  <span className="text-gray-600 px-2 py-0.5 bg-slate-800 rounded text-sm">
                    {log.source}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {view === 'PUNCH' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-bold text-gray-800">Punch History Records</h3>
          {punchError && <p className="text-sm text-red-500 mt-3">{punchError}</p>}
          {!punchError && filteredPunchEntries.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No punch history found for this filter.</p>
          )}
          {filteredPunchEntries.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Time</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Card UID</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Machine</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Arcade</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Tokens Used</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredPunchEntries.map((entry, index) => (
                    <tr key={entry.id ?? `${entry.card_id}-${getEntryTime(entry)}-${index}`} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-gray-600">{formatTimestamp(getEntryTime(entry))}</td>
                      <td className="px-4 py-3 font-mono text-gray-900">{entry.card_id || entry.cardId || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{getMachineValue(entry)}</td>
                      <td className="px-4 py-3 text-gray-700">{entry.arcade_id || entry.arcadeId || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{getPunchTokenValue(entry)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'RECHARGE' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-bold text-gray-800">Recharge History Records</h3>
          {rechargeError && <p className="text-sm text-red-500 mt-3">{rechargeError}</p>}
          {!rechargeError && filteredRechargeEntries.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No recharge history found for this filter.</p>
          )}
          {filteredRechargeEntries.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Time</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Card UID</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Amount</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Tokens Issued</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-sm">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredRechargeEntries.map((entry, index) => (
                    <tr key={entry.id ?? `${entry.card_id}-${getEntryTime(entry)}-${index}`} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-gray-600">{formatTimestamp(getEntryTime(entry))}</td>
                      <td className="px-4 py-3 font-mono text-gray-900">{entry.card_id || entry.cardId || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{getRechargeAmountValue(entry)}</td>
                      <td className="px-4 py-3 text-gray-700">{getTokensIssuedValue(entry)}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-gray-100 rounded text-sm font-medium">{entry.payment_type || entry.paymentMethod || 'CASH'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Logs;
