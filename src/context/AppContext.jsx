import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  API_BASE_URL,
  createMachineRequest,
  createManagerCardRequest,
  createStaffCardRequest,
  decodeJwtPayload,
  deleteManagerCardRequest,
  getAllMachinesRequest,
  getAllManagerCardsRequest,
  getAnalyticsLogsRequest,
  getDashboardSummaryRequest,
  getMachineDetailsRequest,
  getManagerCardRequest,
  getPunchHistoryRequest,
  getRechargeHistoryRequest,
  getRevenueTrendsRequest,
  loginRequest,
  rechargeManagerCardRequest,
  refundManagerCardRequest,
  replaceManagerCardRequest,
  updateMachineStatusRequest,
  blockCardRequest,
  unblockCardRequest,
  getCardTransactionHistoryRequest,
  getLowBalanceAlertRequest,
  getTokenStorageRequest,
  updateTokenStorageRequest,
  pingMachineRequest,
  resetMachineRequest,
  getMachineUsageStatsRequest,
  getSystemStatusRequest,
  getActivityLogsRequest,
  generateDailyReportRequest,
  generateWeeklyReportRequest,
  generateMonthlyReportRequest,
  updatePasswordWithOldRequest,
  getSecretQuestionRequest,
  verifyRecoveryKeyRequest,
  verifySecretQuestionRequest,
  setSecretQuestionRequest,

  generateRecoveryKeyRequest,
  createAdminRequest,
  viewAdminRecoveryKeyRequest,
  superAdminChangePasswordRequest,
  patchManagerMachineRequest,
  deleteAdminMachineRequest
} from '../lib/api';
import { resolveDemoCredentials } from '../lib/demoAdmin';

const AppContext = createContext();

export const useApp = () => useContext(AppContext);

const INITIAL_INVENTORY = [];

const INITIAL_TRANSACTIONS = [];

const INITIAL_MACHINES = [];

const INITIAL_LOCAL_LOGS = [];

const INITIAL_USERS = [];

const INITIAL_SETTINGS = {
  minIssueAmount: 100,
  bonusRules: [{ id: 1, minAmount: 1000, maxAmount: '', bonusType: 'FIXED', bonusValue: 500 }],
  expiryEnabled: false,
  expiryDate: null,
  staffTapLimit: 10
};

const getStoredState = (key, defaultValue) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error(`Error reading ${key} from localStorage`, error);
    return defaultValue;
  }
};

const normalizeSettingsConfig = (rawSettings = INITIAL_SETTINGS) => {
  const minIssueAmount = Math.max(0, parseInt(rawSettings?.minIssueAmount, 10) || 0);
  const normalizedRules = (rawSettings?.bonusRules || []).map((rule) => {
    const minAmount = Math.max(0, parseInt(rule.minAmount, 10) || 0);
    const parsedMax = rule.maxAmount === '' || rule.maxAmount == null
      ? ''
      : Math.max(minAmount, parseInt(rule.maxAmount, 10) || minAmount);

    return {
      ...rule,
      minAmount,
      maxAmount: parsedMax
    };
  });

  return {
    ...INITIAL_SETTINGS,
    ...rawSettings,
    minIssueAmount,
    bonusRules: normalizedRules
  };
};

const normalizeRole = (roleValue, fallbackRole = 'employee') => {
  const role = String(roleValue || '').toLowerCase();
  if (role.includes('admin')) return 'admin';
  if (role.includes('manager') || role.includes('employee')) return 'employee';
  return fallbackRole;
};

const base64UrlEncode = (value) =>
  window
    .btoa(value)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const createDemoAccessToken = ({ username, role, arcadeId }) => {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: username,
      username,
      role,
      user_role: role,
      arcade_id: arcadeId,
      demo: true,
      iat: issuedAt,
      exp: issuedAt + 60 * 60 * 24 * 30
    })
  );

  return `${header}.${payload}.demo`;
};

const normalizeUiMachineStatus = (status) => {
  const normalizedStatus = String(status || '');
  switch (normalizedStatus) {
    case 'ONLINE':
    case 'ACTIVE':
      return 'ACTIVE';
    case 'BUSY':
    case 'busy':
      return 'busy';
    case 'OFFLINE':
    case 'MAINTENANCE':
    case 'Maintenance':
      return 'Maintenance';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'DELETED':
      return 'DELETED';
    default:
      return normalizedStatus || 'ACTIVE';
  }
};

const normalizeApiMachineStatus = (status) => {
  const normalizedStatus = String(status || '');
  switch (normalizedStatus) {
    case 'ONLINE':
    case 'ACTIVE':
      return 'ACTIVE';
    case 'BUSY':
    case 'busy':
      return 'busy';
    case 'OFFLINE':
    case 'MAINTENANCE':
    case 'Maintenance':
      return 'Maintenance';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'DELETED':
      return 'DELETED';
    default:
      return 'ACTIVE';
  }
};

const enrichCardRecord = (card = {}) => ({
  ...card,
  id: card.id || card.card_id || '',
  card_id: card.card_id || card.id || '',
  issuedTo: card.issuedTo || card.owner_name || 'Guest',
  owner_name: card.owner_name || card.issuedTo || 'Guest',
  phoneNumber: card.phoneNumber || card.contact_no || card.phone || '',
  contact_no: card.contact_no || card.phoneNumber || card.phone || '',
  membership: card.membership || card.role || 'MEMBER',
  role: card.role || card.membership || 'MEMBER',
  balance: card.balance ?? 0,
  token_balance: card.token_balance ?? card.balance ?? 0
});

const enrichMachineRecord = (machine = {}) => ({
  ...machine,
  price: machine.price ?? machine.cost_per_play ?? 0,
  cost_per_play: machine.cost_per_play ?? machine.price ?? 0,
  arcadeId: machine.arcadeId ?? machine.arcade_id ?? null,
  arcade_id: machine.arcade_id ?? machine.arcadeId ?? null,
  ipAddress: machine.ipAddress ?? machine.ip_address ?? '',
  ip_address: machine.ip_address ?? machine.ipAddress ?? ''
});

const enrichTransactionRecord = (tx = {}) => ({
  ...tx,
  cardId: tx.cardId || tx.card_id || '',
  card_id: tx.card_id || tx.cardId || '',
  paymentMethod: tx.paymentMethod || tx.payment_type || 'N/A',
  payment_type: tx.payment_type || tx.paymentMethod || 'N/A'
});

const normalizeCardFromApi = (card) => {
  if (!card?.card_id) return null;

  return enrichCardRecord({
    id: card.card_id,
    balance: Number(card.balance || 0),
    token_balance: Number(card.token_balance || card.balance || 0),
    status: card.status || 'ACTIVE',
    lastUsed: card.issue_date || card.issue_data || 'Synced from backend',
    issuedTo: card.owner_name || 'Guest',
    phoneNumber: card.contact_no || '',
    membership: card.membership || card.role || 'MEMBER',
    arcadeId: card.arcade_id || null,
    paymentType: card.payment_type || null,
    backendSynced: true
  });
};

const normalizeMachineFromApi = (machine, currentMachine = null) => enrichMachineRecord({
  ...currentMachine,
  id: machine.id || machine.machine_id,
  name: machine.name || machine.machine_name,
  price: Number(machine.cost_per_play || machine.price || 0),
  status: normalizeUiMachineStatus(machine.status),
  lastPing: currentMachine?.lastPing || 'Synced from backend',
  remark: machine.remark ?? machine.remarks ?? currentMachine?.remark ?? '',
  arcadeId: machine.arcade_id ?? machine.arcadeId ?? currentMachine?.arcadeId ?? null,
  revenueToday: Number(machine.period === 'today' ? (machine.revenue || 0) : (currentMachine?.revenueToday || 0)),
  revenueMonth: Number(machine.period === 'month' ? (machine.revenue || 0) : (currentMachine?.revenueMonth || 0)),
  revenueYear: currentMachine?.revenueYear || 0
});

const getBackendTimestamp = (entry) =>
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

const parseBackendTimestamp = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const normalizedValue = value < 1000000000000 ? value * 1000 : value;
    const date = new Date(normalizedValue);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const trimmedValue = String(value).trim();
  if (!trimmedValue) return null;
  if (/^\d+$/.test(trimmedValue)) return parseBackendTimestamp(Number(trimmedValue));
  const date = new Date(trimmedValue);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatBackendTime = (value) => {
  const parsed = parseBackendTimestamp(value);
  if (!parsed) return value ? String(value) : '-';
  return parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
};

const normalizeRemoteLog = (entry) => {
  const backendTimestamp = getBackendTimestamp(entry);
  const normalizedStatus = String(entry?.status || entry?.level || entry?.type || '').toUpperCase();
  const type = ['ERROR', 'WARNING', 'SUCCESS', 'INFO'].includes(normalizedStatus)
    ? normalizedStatus
    : normalizedStatus.includes('FAIL')
      ? 'ERROR'
      : normalizedStatus.includes('WARN')
        ? 'WARNING'
        : normalizedStatus.includes('SUCCESS')
          ? 'SUCCESS'
          : 'INFO';

  const message = entry?.message ||
    entry?.action ||
    entry?.detail ||
    (entry?.username ? `Login ${String(entry.status || '').toLowerCase()} for ${entry.username}` : 'Backend activity');

  return {
    ...entry,
    id: `remote-${entry.id ?? `${backendTimestamp || Date.now()}`}`,
    type,
    message,
    time: formatBackendTime(backendTimestamp),
    timestamp: backendTimestamp || new Date().toISOString(),
    source: entry?.source || entry?.category || entry?.module || 'Backend Analytics',
    operator: entry?.username || entry?.operator || entry?.user_name || entry?.user || 'System',
    card_id: entry?.card_id || entry?.cardId || '',
    arcade_id: entry?.arcade_id || entry?.arcadeId || '',
    machine_id: entry?.machine_id || entry?.machineId || '',
    payment_type: entry?.payment_type || entry?.paymentMethod || ''
  };
};

const extractSummaryMetric = (summary, keys, fallback = 0) => {
  for (const key of keys) {
    if (summary?.[key] != null) {
      return summary[key];
    }
  }
  return fallback;
};

const normalizeRevenueSeries = (rawSeries) => {
  if (Array.isArray(rawSeries)) {
    return rawSeries.map((item, index) => ({
      name: item.label || item.name || item.time || `P${index + 1}`,
      value: Number(item.value ?? item.revenue ?? item.amount ?? 0),
      revenue: Number(item.revenue ?? item.value ?? item.amount ?? 0)
    }));
  }

  if (rawSeries && typeof rawSeries === 'object') {
    return Object.entries(rawSeries).map(([key, value]) => ({
      name: key,
      value: Number(value || 0),
      revenue: Number(value || 0)
    }));
  }

  return [];
};

export const AppProvider = ({ children }) => {
  // Ensure no stale or mock data is shown; always prefer real-time backend state.
  const [inventory, setInventory] = useState(() => getStoredState('inventory', []));
  const [users, setUsers] = useState([]);
  const [transactions, setTransactions] = useState(() => getStoredState('transactions', []));
  const [machines, setMachines] = useState(() => getStoredState('machines', []));
  const [localLogs, setLocalLogs] = useState(() => getStoredState('logs', []));
  const [remoteLogs, setRemoteLogs] = useState([]);
  const [settings, setSettings] = useState(() => normalizeSettingsConfig(getStoredState('settings', INITIAL_SETTINGS)));
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [revenueTrends, setRevenueTrends] = useState([]);
  const [backendError, setBackendError] = useState('');
  const [isBackendLoading, setIsBackendLoading] = useState(false);
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('user');
    if (!savedUser) return null;

    const parsedUser = JSON.parse(savedUser);
    if (parsedUser?.role === 'admin' && parsedUser?.isDemo) {
      localStorage.removeItem('user');
      localStorage.removeItem('demoAdminPanelData');
      return null;
    }

    return parsedUser;
  });

  const token = user?.token || null;

  const logs = useMemo(() => [...localLogs, ...remoteLogs], [localLogs, remoteLogs]);

  const alerts = useMemo(() => {
    const list = [];
    const blockedCards = inventory.filter((card) => card.status === 'BLOCKED');
    if (blockedCards.length > 0) {
      list.push({
        id: 'alert-blocked',
        type: 'blocked_cards',
        category: 'warning',
        message: 'Blocked Cards',
        count: blockedCards.length,
        time: 'Now'
      });
    }

    machines.forEach((machine) => {
      if (machine.status !== 'ACTIVE' && machine.status !== 'busy') {
        list.push({
          id: `alert-machine-${machine.id}`,
          type: 'machine_status',
          category: 'warning',
          name: machine.name,
          status: machine.status,
          time: 'Now'
        });
      }
    });

    return list;
  }, [inventory, machines]);

  useEffect(() => localStorage.setItem('settings', JSON.stringify(settings)), [settings]);
  useEffect(() => localStorage.setItem('inventory', JSON.stringify(inventory)), [inventory]);
  useEffect(() => localStorage.setItem('transactions', JSON.stringify(transactions)), [transactions]);
  useEffect(() => localStorage.setItem('machines', JSON.stringify(machines)), [machines]);
  useEffect(() => localStorage.setItem('logs', JSON.stringify(localLogs)), [localLogs]);

  const addLog = (type, message, source, operator = null) => {
    const newLog = {
      id: Date.now(),
      type,
      message,
      time: new Date().toLocaleTimeString(),
      timestamp: new Date().toISOString(),
      source,
      operator: operator || (user ? user.username : 'System')
    };
    setLocalLogs((prev) => [newLog, ...prev]);
  };

  const mergeCardIntoInventory = (normalizedCard) => {
    if (!normalizedCard) return;

    setInventory((prev) => {
      const existing = prev.find((card) => card.id === normalizedCard.id);
      if (!existing) {
        return [enrichCardRecord(normalizedCard), ...prev];
      }
      return prev.map((card) => (card.id === normalizedCard.id ? enrichCardRecord({ ...existing, ...normalizedCard }) : card));
    });

    setUsers((prev) => {
      const existing = prev.find((entry) => entry.cardId === normalizedCard.id);
      const nextUser = {
        id: existing?.id || `USR-${Date.now()}`,
        name: normalizedCard.issuedTo || 'Guest',
        phoneNumber: normalizedCard.phoneNumber || '',
        role: normalizedCard.membership || 'MEMBER',
        cardId: normalizedCard.id
      };

      if (existing) {
        return prev.map((entry) => (entry.cardId === normalizedCard.id ? { ...existing, ...nextUser } : entry));
      }

      return [...prev, nextUser];
    });
  };

  const fetchCardDetails = async (cardId) => {
    if (!token) throw new Error('Please login again to sync this card');
    const response = await getManagerCardRequest(token, cardId);
    const normalizedCard = normalizeCardFromApi(response);
    if (normalizedCard) {
      mergeCardIntoInventory(normalizedCard);
    }
    return normalizedCard;
  };

  const refreshBackendData = async () => {
    if (!token || user?.isDemo) {
      setRemoteLogs([]);
      setDashboardSummary(null);
      setRevenueTrends([]);
      return;
    }

    // ALWAYS fetch fresh data from backend; do not use cached or local storage data for inventory/transactions
    setIsBackendLoading(true);
    setBackendError('');

    const commonParams = {
      arcade_id: user?.arcadeId || undefined,
      period: 'day'
    };

    const [summaryResult, trendsResult, logsResult, cardsResult, todayMachinesResult, monthMachinesResult] = await Promise.allSettled([
      getDashboardSummaryRequest(token, commonParams),
      getRevenueTrendsRequest(token, commonParams),
      getAnalyticsLogsRequest(token, { ...commonParams, limit: 100 }),
      getAllManagerCardsRequest(token, { arcade_id: user?.arcadeId || undefined }),
      getAllMachinesRequest(token, 'today'),
      getAllMachinesRequest(token, 'month')
    ]);

    if (summaryResult.status === 'fulfilled') {
      setDashboardSummary(summaryResult.value);
    }

    if (trendsResult.status === 'fulfilled') {
      setRevenueTrends(normalizeRevenueSeries(trendsResult.value?.data || trendsResult.value?.trends || trendsResult.value));
    }

    if (logsResult.status === 'fulfilled') {
      const payload = logsResult.value;
      const entries = Array.isArray(payload?.logs) ? payload.logs : [];
      setRemoteLogs(entries.map(normalizeRemoteLog));
    }

    if (cardsResult.status === 'fulfilled') {
      const payload = cardsResult.value;
      const entries = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.value)
          ? payload.value
          : Array.isArray(payload?.cards)
            ? payload.cards
            : [];

      const nextInventory = entries
        .map(normalizeCardFromApi)
        .filter(Boolean);

      setInventory(nextInventory);
      setUsers(nextInventory.map((card, index) => ({
        id: `USR-BE-${card.id || index}`,
        name: card.issuedTo || 'Guest',
        phoneNumber: card.phoneNumber || '',
        role: card.membership || 'MEMBER',
        cardId: card.id
      })));
    }

    const normalizeMachineList = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.value)) return payload.value;
      if (Array.isArray(payload?.machines)) return payload.machines;
      return [];
    };

    if (todayMachinesResult.status === 'fulfilled' || monthMachinesResult.status === 'fulfilled') {
      const todayMachines = todayMachinesResult.status === 'fulfilled'
        ? normalizeMachineList(todayMachinesResult.value)
        : [];
      const monthMachines = monthMachinesResult.status === 'fulfilled'
        ? normalizeMachineList(monthMachinesResult.value)
        : [];

      const machineMap = new Map();

      todayMachines.forEach((machine) => {
        const normalizedMachine = normalizeMachineFromApi(machine);
        if (normalizedMachine?.id) {
          machineMap.set(normalizedMachine.id, normalizedMachine);
        }
      });

      monthMachines.forEach((machine) => {
        const machineId = machine.id || machine.machine_id;
        const existingMachine = machineMap.get(machineId) || null;
        const normalizedMachine = normalizeMachineFromApi(machine, existingMachine);
        if (normalizedMachine?.id) {
          machineMap.set(normalizedMachine.id, normalizedMachine);
        }
      });

      if (machineMap.size > 0) {
        setMachines(Array.from(machineMap.values()));
      }
      // If backend returns no machines, keep existing local ones
    }

    const failedRequests = [
      summaryResult,
      trendsResult,
      logsResult,
      cardsResult,
      todayMachinesResult,
      monthMachinesResult
    ].filter((result) => result.status === 'rejected');
    const visibleFailure = failedRequests.find((result) => {
      const message = String(result.reason?.message || '').toLowerCase();
      return !message.includes('validate credentials') && !message.includes('401');
    });

    if (visibleFailure) {
      setBackendError(visibleFailure.reason?.message || 'Some backend data could not be loaded');
    }

    setIsBackendLoading(false);
  };

  useEffect(() => {
    if (!token || user?.isDemo) return;
    
    // Initial load
    refreshBackendData().catch((error) => {
      setBackendError(error.message || 'Unable to load backend data');
      setIsBackendLoading(false);
    });
    
    // Poll every 30 seconds
    const intervalId = setInterval(() => {
      refreshBackendData().catch((error) => {
        console.error('Polling failed:', error);
      });
    }, 30000);
    
    // Cleanup interval on unmount or when token changes
    return () => clearInterval(intervalId);
  }, [token, user?.arcadeId]);

  useEffect(() => {
    if (settings?.expiryEnabled && settings?.expiryDate) {
      const now = Date.now();
      const expiryTs = new Date(settings.expiryDate).getTime();
      if (!Number.isNaN(expiryTs) && now >= expiryTs) {
        const hasNonZero = inventory.some((card) => Number(card.balance) > 0);
        if (hasNonZero) {
          setInventory((prev) => prev.map((card) => ({ ...card, balance: 0 })));
          addLog('WARNING', 'All card balances set to 0 due to expiry', 'System');
        }
      }
    }
  }, [settings?.expiryEnabled, settings?.expiryDate, inventory]);

  const login = async (username, password, preferredRole = 'employee') => {
    // ONLY: Try backend login
    const response = await loginRequest(username, password);
    const accessToken = response?.access_token;
    if (accessToken) {
      const claims = decodeJwtPayload(accessToken);
      const role = normalizeRole(claims?.role || claims?.user_role || preferredRole, preferredRole);
      const nextUser = {
        username: claims?.sub || claims?.username || username,
        role,
        token: accessToken,
        tokenType: response?.token_type || 'bearer',
        arcadeId: claims?.arcade_id || claims?.arcadeId || null,
        isDemo: false
      };

      setUser(nextUser);
      localStorage.setItem('user', JSON.stringify(nextUser));
      if (nextUser.role === 'admin') {
        localStorage.removeItem('demoAdminPanelData');
      }
      addLog('INFO', `${role === 'admin' ? 'Admin' : 'Manager'} logged in`, 'Auth', nextUser.username);
      return true;
    }

    return false;
  };

  const logout = () => {
    addLog('INFO', `User ${user?.username} logged out`, 'Auth');
    setUser(null);
    setRemoteLogs([]);
    setDashboardSummary(null);
    setRevenueTrends([]);
    localStorage.removeItem('user');
  };

  const updateDemoSession = (patch = {}) => {
    setUser((prev) => {
      if (!prev?.isDemo) return prev;

      const nextUser = {
        ...prev,
        ...patch
      };

      nextUser.token = createDemoAccessToken({
        username: nextUser.username,
        role: nextUser.role,
        arcadeId: nextUser.arcadeId
      });

      localStorage.setItem('user', JSON.stringify(nextUser));
      return nextUser;
    });
  };

  const updateSettings = (newSettings) => {
    const updated = normalizeSettingsConfig({ ...settings, ...newSettings });
    setSettings(updated);
    localStorage.setItem('settings', JSON.stringify(updated));
    addLog('INFO', 'System settings updated', 'Settings');
  };

  const addUser = (nextUser) => {
    setUsers((prev) => [...prev, nextUser]);
    addLog('SUCCESS', `User added: ${nextUser.name} (${nextUser.role})`, 'Users');
  };

  const updateUser = (updatedUser) => {
    setUsers((prev) => prev.map((entry) => (entry.id === updatedUser.id ? updatedUser : entry)));
    addLog('INFO', `User updated: ${updatedUser.name}`, 'Users');
  };

  const deleteUser = (userId) => {
    setUsers((prev) => prev.filter((entry) => entry.id !== userId));
    addLog('WARNING', `User deleted: ${userId}`, 'Users');
  };

  const addCard = (card) => {
    setInventory((prev) => [enrichCardRecord(card), ...prev]);
  };

  const updateCard = (updatedCard) => {
    const normalizedCard = enrichCardRecord(updatedCard);
    setInventory((prev) => prev.map((card) => (card.id === normalizedCard.id ? normalizedCard : card)));
    const oldCard = inventory.find((card) => card.id === updatedCard.id);
    if (oldCard && oldCard.balance !== normalizedCard.balance) {
      const diff = normalizedCard.balance - oldCard.balance;
      const action = diff > 0 ? 'added' : 'deducted';
      addLog('INFO', `Card ${normalizedCard.id} balance ${action} by ${Math.abs(diff)} tokens`, 'Inventory');
    } else if (oldCard && oldCard.status !== normalizedCard.status) {
      addLog('WARNING', `Card ${normalizedCard.id} status changed to ${normalizedCard.status}`, 'Inventory');
    }
  };

  const deleteCard = (id) => {
    setInventory((prev) => prev.filter((card) => card.id !== id));
    addLog('WARNING', `Card ${id} deleted from system`, 'Inventory');
  };

  const addTransaction = (tx) => {
    const normalized = enrichTransactionRecord({
      paymentMethod: tx.paymentMethod || 'N/A',
      paymentRef: tx.paymentRef || null,
      ...tx
    });
    setTransactions((prev) => [normalized, ...prev]);
  };

  const updateMachine = (updatedMachine) => {
    const normalizedMachine = enrichMachineRecord(updatedMachine);
    setMachines((prev) => prev.map((machine) => (machine.id === normalizedMachine.id ? normalizedMachine : machine)));
    const oldMachine = machines.find((machine) => machine.id === updatedMachine.id);
    if (oldMachine) {
      const changes = [];
      if (oldMachine.status !== normalizedMachine.status) changes.push(`status ${oldMachine.status} -> ${normalizedMachine.status}`);
      if ((oldMachine.type || '') !== (normalizedMachine.type || '')) changes.push(`type ${oldMachine.type || 'N/A'} -> ${normalizedMachine.type || 'N/A'}`);
      if ((oldMachine.price ?? 0) !== (normalizedMachine.price ?? 0)) changes.push(`cost ${oldMachine.price ?? 0} -> ${normalizedMachine.price ?? 0} tokens`);
      if ((oldMachine.remark || '') !== (normalizedMachine.remark || '')) changes.push('remark updated');
      addLog('INFO', `Machine ${normalizedMachine.id} (${normalizedMachine.name}) updated${changes.length ? `: ${changes.join(' | ')}` : ''}`, 'Machines');
    } else {
      addLog('INFO', `Machine ${normalizedMachine.id} (${normalizedMachine.name}) updated`, 'Machines');
    }
  };

  const addMachine = (machine) => {
    const normalizedMachine = enrichMachineRecord(machine);
    setMachines((prev) => [...prev, normalizedMachine]);
    addLog('SUCCESS', `New machine added: ${normalizedMachine.id} (${normalizedMachine.name}) | Type: ${normalizedMachine.type} | Status: ${normalizedMachine.status} | Cost: ${normalizedMachine.price ?? 0} tokens`, 'Machines');
  };

  const deleteMachine = (id) => {
    setMachines((prev) => prev.filter((machine) => machine.id !== id));
    addLog('WARNING', `Machine ${id} removed`, 'Machines');
  };

  const createManagedCard = async ({ cardId, ownerName, contactNo, membership, paymentType = 'CASH', balance = 0, token_balance = 0, staff = false, arcadeId: overrideArcadeId = '' }) => {
    if (!token) throw new Error('Please login again to create cards');
    const tokenClaims = decodeJwtPayload(token);
    const arcadeId = overrideArcadeId || user?.arcadeId || tokenClaims?.arcade_id || tokenClaims?.arcadeId || null;

    const payload = {
      card_id: cardId,
      owner_name: ownerName,
      contact_no: contactNo,
      balance: Number(balance || 0),
      token_balance: Number(token_balance || balance || 0),
      arcade_id: arcadeId || null,
      membership: membership || 'MEMBER',
      payment_method: staff ? 'SYSTEM' : (paymentType || 'CASH')
    };

    const response = staff
      ? await createStaffCardRequest(token, payload)
      : await createManagerCardRequest(token, payload);

    // If staff card has an initial balance, explicitly recharge it to ensure it's set
    if (staff && Number(balance) > 0) {
      try {
        await rechargeManagedCard({ cardId, amount: balance });
      } catch (e) {
        console.warn('Initial balance recharge failed, but card was created:', e);
      }
    }

    const syncedResponse = await getManagerCardRequest(token, cardId).catch(() => response);

    const normalizedCard = normalizeCardFromApi(syncedResponse) || normalizeCardFromApi(response) || {
      id: cardId,
      balance: Number(balance || 0),
      token_balance: Number(token_balance || balance || 0),
      status: 'ACTIVE',
      lastUsed: 'Synced from backend',
      issuedTo: ownerName,
      phoneNumber: contactNo,
      membership,
      arcadeId,
      backendSynced: true
    };

    // Force balances for staff cards if we just recharged it or provided it
    if (staff && Number(balance) > 0) {
      normalizedCard.balance = Number(balance);
      normalizedCard.token_balance = Number(token_balance || balance);
    }

    mergeCardIntoInventory(normalizedCard);
    return normalizedCard;
  };

  const rechargeManagedCard = async ({ cardId, amount, token_balance, conversion_ratio = 1 }) => {
    if (!token) throw new Error('Please login again to recharge cards');
    await rechargeManagerCardRequest(token, {
      card_id: cardId,
      amount: Number(amount),
      token_balance: Number(token_balance || amount),
      conversion_ratio: Number(conversion_ratio)
    });
    const syncedCard = await fetchCardDetails(cardId).catch(() => null);
    return syncedCard;
  };

  const punchCard = async ({ cardId, machineId }) => {
    // Punch doesn't strictly require token in the schema image but apiRequest usually uses it if available.
    // However, punchRequest in api.js doesn't take token in its signature currently.
    await punchRequest({
      card_id: cardId,
      machine_id: machineId
    });
    const syncedCard = await fetchCardDetails(cardId).catch(() => null);
    return syncedCard;
  };

  const refundManagedCard = async ({ cardId, reason, amount }) => {
    if (!token) throw new Error('Please login again to refund cards');
    const response = await refundManagerCardRequest(token, {
      card_id: cardId,
      reason: reason || 'Customer request',
      refund_amount: Number(amount),
      tokens_to_deduct: Number(amount)
    });

    const syncedCard = await fetchCardDetails(cardId).catch(() => null);
    if (!syncedCard) {
      setInventory((prev) => prev.map((card) => (
        card.id === cardId
          ? {
              ...card,
              balance: Number(response?.new_balance ?? 0),
              token_balance: Number(response?.new_token_balance ?? response?.new_balance ?? 0),
              backendSynced: true,
              lastUsed: 'Refund synced from backend'
            }
          : card
      )));
    }
    return syncedCard || response;
  };

  const removeManagedCard = async (cardId) => {
    if (!token) throw new Error('Please login again to delete cards');
    await deleteManagerCardRequest(token, cardId);
    deleteCard(cardId);
  };

  const replaceManagedCard = async ({ oldCardId, newCardId, reason }) => {
    if (!token) throw new Error('Please login again to replace cards');
    const tokenClaims = decodeJwtPayload(token);
    const arcadeId = user?.arcadeId || tokenClaims?.arcade_id || tokenClaims?.arcadeId || null;
    const oldCard = inventory.find((card) => card.id === oldCardId);
    const response = await replaceManagerCardRequest(token, {
      old_card_id: oldCardId,
      new_card_id: newCardId,
      reason: reason || 'Lost',
      arcade_id: arcadeId
    });

    setInventory((prev) => prev.flatMap((card) => {
      if (card.id === oldCardId) {
        return [{ ...card, status: 'BLOCKED', balance: 0, lastUsed: 'Replaced in backend', backendSynced: true }];
      }
      return [card];
    }));

    const replacementCard = {
      id: response?.new_card_id || newCardId,
      balance: Number(response?.transferred_balance ?? oldCard?.balance ?? 0),
      token_balance: Number(response?.transferred_token_balance ?? oldCard?.token_balance ?? response?.transferred_balance ?? oldCard?.balance ?? 0),
      status: 'ACTIVE',
      lastUsed: 'Transferred from backend',
      issuedTo: response?.owner_name || oldCard?.issuedTo || 'Replacement Guest',
      phoneNumber: response?.contact_no || oldCard?.phoneNumber || '',
      membership: response?.membership || oldCard?.membership || 'MEMBER',
      backendSynced: true
    };
    mergeCardIntoInventory(replacementCard);
    return response;
  };

  const createManagedMachine = async (machine) => {
    if (!token) throw new Error('Please login again to create machines');
    const tokenClaims = decodeJwtPayload(token);
    const arcadeId = machine.arcadeId || machine.arcade_id || user?.arcadeId || tokenClaims?.arcade_id || tokenClaims?.arcadeId || null;
    if (!arcadeId) throw new Error('Arcade ID is missing in your login token');

    const payload = {
      id: machine.id,
      name: machine.name,
      status: normalizeApiMachineStatus(machine.status),
      cost_per_play: Number(machine.price || 0),
      arcade_id: arcadeId,
      ip_address: machine.ipAddress || '',
      secret_key: machine.secretKey || ''
    };

    if (machine.remark?.trim()) {
      payload.remark = machine.remark.trim();
    }

    const response = await createMachineRequest(token, payload);

    const normalizedMachine = normalizeMachineFromApi(
      {
        id: response?.id || machine.id,
        name: response?.name || machine.name,
        cost_per_play: response?.cost_per_play ?? machine.price,
        status: response?.status || normalizeApiMachineStatus(machine.status),
        arcade_id: response?.arcade_id ?? arcadeId,
        remark: response?.remark ?? payload.remark ?? machine.remark ?? ''
      },
      {
        ...machine,
        arcadeId,
        revenueToday: 0,
        revenueMonth: 0,
        revenueYear: 0,
        lastPing: 'Synced from backend'
      }
    );

    addMachine(normalizedMachine);
    return normalizedMachine;
  };

  const syncMachineDetails = async (machineName, currentMachine = null) => {
    if (!token) throw new Error('Please login again to sync machines');
    const response = await getMachineDetailsRequest(token, machineName);
    const normalizedMachine = normalizeMachineFromApi(response, currentMachine);
    setMachines((prev) => {
      const exists = prev.some((machine) => machine.id === normalizedMachine.id);
      if (!exists) return [normalizedMachine, ...prev];
      return prev.map((machine) => (machine.id === normalizedMachine.id ? { ...machine, ...normalizedMachine } : machine));
    });
    return normalizedMachine;
  };

  const updateManagedMachineStatus = async ({ machineId, status, currentMachine = null }) => {
    if (!token) throw new Error('Please login again to update machine status');
    if (!machineId) throw new Error('Machine ID is required');

    const apiStatus = normalizeApiMachineStatus(status);
    const response = await updateMachineStatusRequest(token, machineId, {
      new_status: apiStatus
    });

    const nextMachine = enrichMachineRecord({
      ...currentMachine,
      id: currentMachine?.id || machineId,
      status: normalizeUiMachineStatus(response?.status || apiStatus)
    });

    setMachines((prev) => {
      const exists = prev.some((machine) => machine.id === nextMachine.id);
      if (!exists) return prev;
      return prev.map((machine) => (machine.id === nextMachine.id ? { ...machine, ...nextMachine } : machine));
    });

    return nextMachine;
  };

  const isBackendCard = (card) => Boolean(card?.backendSynced);

  const clearDatabase = () => {
    setInventory([]);
    setTransactions([]);
    setMachines([]);
    setLocalLogs([]);
    localStorage.removeItem('inventory');
    localStorage.removeItem('transactions');
    localStorage.removeItem('machines');
    localStorage.removeItem('logs');
  };

  const getExportData = () => ({
    inventory,
    transactions,
    machines,
    logs,
    settings
  });

  const fetchAnalyticsLogs = useCallback(async (params = {}) => {
    if (!token) return;
    const result = await getAnalyticsLogsRequest(token, params);
    const entries = Array.isArray(result?.logs) ? result.logs : [];
    const normalized = entries.map(normalizeRemoteLog);
    setRemoteLogs(normalized);
    return normalized;
  }, [token]);

  const updateAnalytics = useCallback(async (period = 'day') => {
    if (!token) return;
    setIsBackendLoading(true);
    try {
      const commonParams = {
        arcade_id: user?.arcadeId || undefined,
        period
      };
      const [summary, trends] = await Promise.all([
        getDashboardSummaryRequest(token, commonParams),
        getRevenueTrendsRequest(token, commonParams)
      ]);
      setDashboardSummary(summary);
      setRevenueTrends(normalizeRevenueSeries(trends?.data || trends?.trends || trends));
    } catch (error) {
      console.error('Failed to update analytics', error);
    } finally {
      setIsBackendLoading(false);
    }
  }, [token, user?.arcadeId]);

  const fetchRechargeHistory = async (params = {}) => {
    if (!token) throw new Error('Authentication required');
    const result = await getRechargeHistoryRequest(token, {
      arcade_id: user?.arcadeId || undefined,
      ...params
    });
    return result;
  };

  const fetchPunchHistory = async (params = {}) => {
    if (!token) throw new Error('Authentication required');
    const result = await getPunchHistoryRequest(token, {
      arcade_id: user?.arcadeId || undefined,
      ...params
    });
    return result;
  };

  const blockManagedCard = async (cardId, reason) => {
    if (!token) throw new Error('Please login again to block cards');
    await blockCardRequest(token, cardId, reason);
    setInventory((prev) => prev.map((card) =>
      card.id === cardId ? { ...card, status: 'BLOCKED' } : card
    ));
    addLog('WARNING', `Card ${cardId} blocked: ${reason}`, 'Cards');
  };

  const unblockManagedCard = async (cardId) => {
    if (!token) throw new Error('Please login again to unblock cards');
    await unblockCardRequest(token, cardId);
    setInventory((prev) => prev.map((card) =>
      card.id === cardId ? { ...card, status: 'ACTIVE' } : card
    ));
    addLog('INFO', `Card ${cardId} unblocked`, 'Cards');
  };

  const fetchCardTransactionHistory = async (cardId, limit = 50) => {
    if (!token) throw new Error('Authentication required');
    return await getCardTransactionHistoryRequest(token, cardId, limit);
  };

  const fetchLowBalanceAlerts = async (threshold = 100) => {
    if (!token) throw new Error('Authentication required');
    return await getLowBalanceAlertRequest(token, threshold);
  };

  const fetchTokenStorage = async () => {
    if (!token) throw new Error('Authentication required');
    return await getTokenStorageRequest(token);
  };

  const updateManagedTokenStorage = async (data) => {
    if (!token) throw new Error('Authentication required');
    return await updateTokenStorageRequest(token, data);
  };

  const pingManagedMachine = async (machineId) => {
    if (!token) throw new Error('Authentication required');
    return await pingMachineRequest(token, machineId);
  };

  const resetManagedMachine = async (machineId) => {
    if (!token) throw new Error('Authentication required');
    return await resetMachineRequest(token, machineId);
  };

  const fetchMachineUsageStats = async (machineId, period = 'day') => {
    if (!token) throw new Error('Authentication required');
    return await getMachineUsageStatsRequest(token, machineId, period);
  };

  const fetchSystemStatus = async () => {
    if (!token) throw new Error('Authentication required');
    return await getSystemStatusRequest(token);
  };

  const fetchFullActivityLogs = async (params = {}) => {
    if (!token) throw new Error('Authentication required');
    return await getActivityLogsRequest(token, params);
  };

  const generateDailyReport = async (date) => {
    if (!token) throw new Error('Authentication required');
    return await generateDailyReportRequest(token, date);
  };

  const generateWeeklyReport = async (startDate, endDate) => {
    if (!token) throw new Error('Authentication required');
    return await generateWeeklyReportRequest(token, startDate, endDate);
  };

  const generateMonthlyReport = async (year, month) => {
    if (!token) throw new Error('Authentication required');
    return await generateMonthlyReportRequest(token, year, month);
  };

  const updatePasswordWithOld = async (oldPassword, newPassword) => {
    if (!token) throw new Error('Please login again to update password');
    if (oldPassword === newPassword) throw new Error('New password must be different from the old password');
    return await updatePasswordWithOldRequest(token, oldPassword, newPassword);
  };

  const generateRecoveryKey = async (adminUsername, recoveryKeys) => {
    if (!token) throw new Error('Please login again to generate recovery keys');
    return await generateRecoveryKeyRequest(token, adminUsername, recoveryKeys);
  };

  const createAdminAccount = async (username, password, phoneNumber) => {
    if (!token) throw new Error('Please login again to create admin accounts');
    return await createAdminRequest(token, username, password, phoneNumber);
  };

  const viewAdminRecoveryKey = async (adminUsername) => {
    if (!token) throw new Error('Please login again to view recovery keys');
    return await viewAdminRecoveryKeyRequest(token, adminUsername);
  };

  const superAdminChangePassword = async (oldPassword, newPassword) => {
    if (!token) throw new Error('Please login again to change password');
    if (oldPassword === newPassword) throw new Error('New password must be different from the old password');
    return await superAdminChangePasswordRequest(token, oldPassword, newPassword);
  };

  const patchManagedMachine = async (machineId, { status, cost }) => {
    if (!token) throw new Error('Please login again to update machine');
    const apiStatus = status ? normalizeApiMachineStatus(status) : undefined;
    const response = await patchManagerMachineRequest(token, machineId, { status: apiStatus, cost });
    await refreshBackendData();
    return response;
  };

  const deleteManagedMachine = async (machineId) => {
    if (!token) throw new Error('Please login again to delete machine');
    await deleteAdminMachineRequest(token, machineId);
    deleteMachine(machineId);
  };

  const setSecretQuestion = async (secretQuestion, secretAnswer) => {
    if (!token) throw new Error('Please login again to set secret question');
    return await setSecretQuestionRequest(token, { secret_question: secretQuestion, secret_answer: secretAnswer });
  };

  const getSecretQuestion = async (username) => {
    return await getSecretQuestionRequest(username);
  };

  const verifySecretQuestion = async (username, secretAnswer, newPassword) => {
    return await verifySecretQuestionRequest({ username, secret_answer: secretAnswer, new_password: newPassword });
  };

  const verifyRecoveryKey = async (username, recoveryKey, newPassword) => {
    return await verifyRecoveryKeyRequest(username, recoveryKey, newPassword);
  };

  return (
    <AppContext.Provider
      value={{
        inventory,
        users,
        transactions,
        machines,
        remoteLogs,
        logs,
        localLogs,
        user,
        settings,
        alerts,
        dashboardSummary,
        revenueTrends,
        backendError,
        isBackendLoading,
        apiBaseUrl: API_BASE_URL,
        login,
        logout,
        updateDemoSession,
        addUser,
        updateUser,
        deleteUser,
        addCard,
        updateCard,
        deleteCard,
        addTransaction,
        updateMachine,
        addMachine,
        deleteMachine,
        addLog,
        updateSettings,
        clearDatabase,
        getExportData,
        refreshBackendData,
        fetchCardDetails,
        createManagedCard,
        rechargeManagedCard,
        punchCard,
        refundManagedCard,
        removeManagedCard,
        replaceManagedCard,
        createManagedMachine,
        updateManagedMachineStatus,
        syncMachineDetails,
        fetchAnalyticsLogs,
        updateAnalytics,
        fetchRechargeHistory,
        fetchPunchHistory,
        isBackendCard,
        blockManagedCard,
        unblockManagedCard,
        fetchCardTransactionHistory,
        fetchLowBalanceAlerts,
        fetchTokenStorage,
        updateManagedTokenStorage,
        pingManagedMachine,
        resetManagedMachine,
        fetchMachineUsageStats,
        fetchSystemStatus,
        fetchFullActivityLogs,
        generateDailyReport,
        generateWeeklyReport,
        generateMonthlyReport,
        updatePasswordWithOld,
        generateRecoveryKey,
        createAdminAccount,
        viewAdminRecoveryKey,
        superAdminChangePassword,
        getSecretQuestion,
        verifySecretQuestion,
        verifyRecoveryKey,
        setSecretQuestion,
        patchManagedMachine,
        deleteManagedMachine
      }}>
      {children}
    </AppContext.Provider>
  );
};
