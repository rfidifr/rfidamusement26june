import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { getPunchHistoryRequest, getRechargeHistoryRequest } from '../lib/api';
import { Clock, LogIn, CreditCard, Layers } from 'lucide-react';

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

const formatTimestamp = (val) => {
  const d = parseEntryTimestamp(val);
  if (!d) return val ? String(val) : '-';

  return d.toLocaleString('en-IN', {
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

const ManagerLogs = () => {
  const { logs, user, fetchAnalyticsLogs } = useApp();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const view = queryParams.get('view') || 'MIXED';

  const [punchHistory, setPunchHistory] = useState(null);
  const [rechargeHistory, setRechargeHistory] = useState(null);
  const [punchError, setPunchError] = useState('');
  const [rechargeError, setRechargeError] = useState('');
  const [arcadeIdFilter, setArcadeIdFilter] = useState('');
  const [cardIdFilter, setCardIdFilter] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('ALL');
  const [limitFilter, setLimitFilter] = useState(100);

  const getEntryTime = (entry) => getEntryTimestamp(entry) || '-';
  const getMachineValue = (entry) => entry.machine_id || entry.machineId || entry.machine_name || entry.machineName || '-';
  const getRechargeAmountValue = (entry) => entry.amount || entry.recharge_amount || entry.paid_amount || 0;
  const getTokensIssuedValue = (entry) => entry.tokens_issued || entry.token_balance || entry.credited_tokens || entry.final_balance || entry.balance_added || '-';
  const getPunchTokenValue = (entry) => entry.cost_per_play || entry.cost_at_time || entry.token_cost || entry.amount || entry.cost || '0';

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

  const filteredLogs = sortNewestFirst(logs.filter((log) => {
    const normalizedArcade = arcadeIdFilter.trim().toLowerCase();
    const normalizedCardId = cardIdFilter.trim().toLowerCase();
    const normalizedMessage = String(log.message || '').toLowerCase();

    const matchesArcade = !normalizedArcade || [
      log.message,
      log.source,
      log.operator,
      log.arcade_id,
      log.arcadeId
    ].some((value) => String(value || '').toLowerCase().includes(normalizedArcade));

    const matchesCardId = !normalizedCardId || [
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

    return matchesArcade && matchesCardId && matchesView && isWithinRange(getEntryTime(log));
  }));

  const filteredPunchEntries = sortNewestFirst(punchEntries.filter((entry) => {
    const normalizedArcade = arcadeIdFilter.trim().toLowerCase();
    const normalizedCardId = cardIdFilter.trim().toLowerCase();
    const matchesArcade = !normalizedArcade || String(entry.arcade_id || entry.arcadeId || '').toLowerCase().includes(normalizedArcade);
    const matchesCardId = !normalizedCardId || [
      entry.card_id,
      entry.cardId,
      entry.machine_id,
      entry.machineId,
      entry.machine_name,
      entry.machineName
    ].some((value) => String(value || '').toLowerCase().includes(normalizedCardId));
    return matchesArcade && matchesCardId && isWithinRange(getEntryTime(entry));
  }));

  const filteredRechargeEntries = sortNewestFirst(rechargeEntries.filter((entry) => {
    const normalizedArcade = arcadeIdFilter.trim().toLowerCase();
    const normalizedCardId = cardIdFilter.trim().toLowerCase();
    const matchesArcade = !normalizedArcade || String(entry.arcade_id || entry.arcadeId || '').toLowerCase().includes(normalizedArcade);
    const matchesCardId = !normalizedCardId || [
      entry.card_id,
      entry.cardId,
      entry.machine_id,
      entry.machineId,
      entry.machine_name,
      entry.machineName
    ].some((value) => String(value || '').toLowerCase().includes(normalizedCardId));
    return matchesArcade && matchesCardId && isWithinRange(getEntryTime(entry));
  }));

  useEffect(() => {
    const loadPunchHistory = async () => {
      try {
        setPunchError('');
        const params = {
          limit: limitFilter,
          arcade_id: arcadeIdFilter.trim() || user?.arcadeId || undefined,
          card_id: cardIdFilter.trim() || undefined
        };
        const result = await getPunchHistoryRequest(user?.token, params);
        setPunchHistory(result);
      } catch (error) {
        setPunchError(error.message || 'Unable to load punch history');
      }
    };

    const loadRechargeHistory = async () => {
      try {
        setRechargeError('');
        const params = {
          limit: limitFilter,
          arcade_id: arcadeIdFilter.trim() || user?.arcadeId || undefined,
          card_id: cardIdFilter.trim() || undefined
        };
        const result = await getRechargeHistoryRequest(user?.token, params);
        setRechargeHistory(result);
      } catch (error) {
        setRechargeError(error.message || 'Unable to load recharge history');
      }
    };

    const loadAnalyticsLogs = async () => {
      const periodMap = {
        'HOURLY': 'hour',
        'DAILY': 'day',
        'WEEKLY': 'week',
        'MONTHLY': 'month',
        'YEARLY': 'year'
      };

      const params = {
        limit: limitFilter,
        arcade_id: arcadeIdFilter.trim() || user?.arcadeId || undefined
      };

      if (userIdFilter.trim()) params.user_id = parseInt(userIdFilter.trim(), 10);
      if (periodMap[timeFilter]) params.period = periodMap[timeFilter];

      try {
        await fetchAnalyticsLogs(params);
      } catch (error) {
        console.error('Failed to load analytics logs', error);
      }
    };

    if (user?.token) {
      if (view === 'PUNCH') void loadPunchHistory();
      if (view === 'RECHARGE') void loadRechargeHistory();
      if (view === 'LOGIN' || view === 'MIXED') void loadAnalyticsLogs();
    }
  }, [user?.token, user?.arcadeId, view, arcadeIdFilter, cardIdFilter, userIdFilter, timeFilter, limitFilter, fetchAnalyticsLogs]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          {view === 'PUNCH' && <><Clock className="text-indigo-600" /> Audit: Punch History</>}
          {view === 'LOGIN' && <><LogIn className="text-indigo-600" /> Audit: System Logins</>}
          {view === 'RECHARGE' && <><CreditCard className="text-indigo-600" /> Audit: Recharge History</>}
          {view === 'MIXED' && <><Layers className="text-indigo-600" /> Audit: Mixed Logs</>}
        </h2>
        <span className="text-sm text-gray-500">
          Records: {view === 'PUNCH' ? filteredPunchEntries.length : view === 'RECHARGE' ? filteredRechargeEntries.length : filteredLogs.length}
        </span>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Arcade ID Filter</label>
            <input
              type="text"
              value={arcadeIdFilter}
              onChange={(e) => setArcadeIdFilter(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="Global view if blank"
            />
          </div>
          {(view === 'LOGIN' || view === 'MIXED') ? (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">User ID Filter</label>
              <input
                type="number"
                value={userIdFilter}
                onChange={(e) => setUserIdFilter(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                placeholder="Integer User ID..."
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Card ID / Machine Filter</label>
              <input
                type="text"
                value={cardIdFilter}
                onChange={(e) => setCardIdFilter(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                placeholder="Filter by card or machine..."
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Time Period</label>
            <select
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
            >
              <option value="HOURLY">Hourly</option>
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
              <option value="ALL">All</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Limit</label>
            <input
              type="number"
              min="1"
              max="500"
              value={limitFilter}
              onChange={(e) => setLimitFilter(parseInt(e.target.value, 10) || 100)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {(view === 'MIXED' || view === 'LOGIN') && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-500 uppercase">Time</th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-500 uppercase">Operator</th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-500 uppercase">Type</th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-500 uppercase">Action Details</th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-500 uppercase">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-6 py-8 text-center text-gray-500 text-base">
                      No logs found for this filter.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-base font-mono text-gray-600">
                        {formatTimestamp(getEntryTime(log))}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-indigo-600">
                        {log.operator || 'System'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-sm rounded-full font-bold uppercase ${
                          log.type === 'ERROR' ? 'bg-red-100 text-red-600' :
                          log.type === 'WARNING' ? 'bg-amber-100 text-amber-600' :
                          log.type === 'SUCCESS' ? 'bg-green-100 text-green-600' :
                          'bg-blue-100 text-blue-600'
                        }`}>
                          {log.type}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-base text-gray-700">
                        {log.message}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-400">
                        {log.source}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'RECHARGE' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-bold text-gray-800">Audit: Recharge History Records</h3>
          {rechargeError && <p className="text-sm text-red-500 mt-3">{rechargeError}</p>}
          {!rechargeError && filteredRechargeEntries.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No recharge history found.</p>
          )}
          {filteredRechargeEntries.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Time</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Card UID</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Amount</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Tokens Issued</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Payment</th>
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
                        <span className="px-2 py-1 bg-gray-100 rounded text-xs font-medium">{entry.payment_type || entry.paymentMethod || 'CASH'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'PUNCH' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-bold text-gray-800">Audit: Punch History Records</h3>
          {punchError && <p className="text-sm text-red-500 mt-3">{punchError}</p>}
          {!punchError && filteredPunchEntries.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No punch history found.</p>
          )}
          {filteredPunchEntries.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Time</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Card UID</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Machine</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Arcade</th>
                    <th className="px-4 py-3 font-semibold text-gray-500 uppercase">Tokens Used</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredPunchEntries.map((entry, index) => (
                    <tr key={entry.id ?? `${entry.card_id}-${getEntryTime(entry)}-${index}`} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-gray-600">{formatTimestamp(getEntryTime(entry))}</td>
                      <td className="px-4 py-3 font-mono text-gray-900">{entry.card_id || entry.cardId || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{getMachineValue(entry)}</td>
                      <td className="px-4 py-3 text-gray-700">{entry.arcade_id || entry.arcadeId || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{getPunchTokenValue(entry)} tokens</td>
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

export default ManagerLogs;
