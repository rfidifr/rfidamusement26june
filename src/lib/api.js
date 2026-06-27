const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

const toQueryString = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.append(key, value);
    }
  });
  const query = search.toString();
  return query ? `?${query}` : '';
};

const buildHeaders = (token, extraHeaders = {}) => {
  const headers = {
    Accept: 'application/json',
    ...extraHeaders
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const parseJsonSafely = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
};

export const decodeJwtPayload = (token) => {
  try {
    const [, payload] = String(token || '').split('.');
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(window.atob(padded));
  } catch {
    return null;
  }
};

export const apiRequest = async (path, options = {}) => {
  const {
    token,
    method = 'GET',
    data,
    headers,
    form = false
  } = options;

  const requestHeaders = buildHeaders(
    token,
    form
      ? headers
      : {
          'Content-Type': 'application/json',
          ...headers
        }
  );

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body:
        data == null
          ? undefined
          : form
            ? new URLSearchParams(data).toString()
            : JSON.stringify(data)
    });
  } catch (error) {
    throw new Error('Backend error. Please check backend/database logs.');
  }

  const payload = await parseJsonSafely(response);
  if (!response.ok) {
    const detail = payload?.detail;
    const baseMessage = Array.isArray(detail)
      ? detail.map((item) => item?.msg).filter(Boolean).join(', ')
      : detail || payload?.message || `Request failed with status ${response.status}`;
    const isAuthFailure =
      response.status === 401 ||
      String(baseMessage || '').toLowerCase().includes('could not validate credentials');
    const message = response.status >= 500
      ? `${baseMessage}. Backend error. Please check backend/database logs.`
      : isAuthFailure
        ? 'Your login session expired or is invalid. Please log out and sign in again.'
      : baseMessage;
    const error = new Error(message);
    error.status = response.status;
    error.isAuthFailure = isAuthFailure;
    throw error;
  }

  return payload;
};

export const loginRequest = (username, password) => {
  console.log('🔐 loginRequest called with:', { username, password });
  return apiRequest('/token', {
    method: 'POST',
    form: true,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    data: {
      username,
      password
    }
  });
};

const compactPayload = (payload = {}) =>
  Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

const tryRequestVariants = async (variants = []) => {
  let lastError;

  for (const run of variants) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      if (error?.isAuthFailure) {
        throw error;
      }
    }
  }

  throw lastError || new Error('Request failed');
};

export const createManagerCardRequest = (token, payload) =>
  apiRequest('/manager/create_card', {
    method: 'POST',
    token,
    data: payload
  });

export const createStaffCardRequest = (token, payload) =>
  apiRequest('/manager/create_card_staff', {
    method: 'POST',
    token,
    data: payload
  });

export const getManagerCardRequest = (token, cardId) =>
  apiRequest(`/manager/view_card/${encodeURIComponent(cardId)}`, {
    token
  });

export const getAllManagerCardsRequest = (token, params) =>
  apiRequest(`/manager/view_all_cards${toQueryString(params)}`, {
    token
  });

export const rechargeManagerCardRequest = (token, payload) =>
  tryRequestVariants([
    () => apiRequest('/manager/recharge', {
      method: 'PUT',
      token,
      data: compactPayload(payload)
    }),
    () => apiRequest('/manager/recharge', {
      method: 'PUT',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: compactPayload(payload)
    }),
    () => apiRequest(`/manager/recharge${toQueryString(compactPayload(payload))}`, {
      method: 'PUT',
      token
    })
  ]);

const buildRefundPayload = (payload = {}) => {
  const cardId = payload?.card_id ?? payload?.card_uid ?? payload?.cardId ?? payload?.card ?? '';
  const refundAmount = payload?.refund_amount ?? payload?.amount ?? payload?.refundAmount ?? payload?.refund_tokens;
  const reason = payload?.reason ?? payload?.refund_reason ?? payload?.refundReason ?? '';

  return compactPayload({
    card_id: cardId,
    refund_amount: refundAmount,
    tokens_to_deduct: payload?.tokens_to_deduct ?? refundAmount,
    reason
  });
};

export const refundManagerCardRequest = (token, payload) =>
  tryRequestVariants([
    () => apiRequest('/manager/refund', {
      method: 'PUT',
      token,
      data: buildRefundPayload(payload)
    }),
    () => apiRequest('/manager/refund', {
      method: 'PUT',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: buildRefundPayload(payload)
    }),
    () => apiRequest(`/manager/refund${toQueryString(buildRefundPayload(payload))}`, {
      method: 'PUT',
      token
    })
  ]);

export const deleteManagerCardRequest = (token, cardId) =>
  apiRequest(`/manager/cards/${encodeURIComponent(cardId)}`, {
    method: 'DELETE',
    token
  });

export const replaceManagerCardRequest = (token, payload) =>
  apiRequest('/manager/cards/replace', {
    method: 'POST',
    token,
    data: payload
  }).catch((error) => {
    if (!String(error?.message || '').toLowerCase().includes('validate credentials')) {
      throw error;
    }

    return apiRequest('/manager/replace_card', {
      method: 'POST',
      token,
      data: payload
    });
  });

export const createMachineRequest = (token, payload) =>
  apiRequest('/admin/new_machine', {
    method: 'POST',
    token,
    data: compactPayload({
      id: payload?.id || payload?.machine_id,
      name: payload?.name,
      status: payload?.status,
      cost_per_play: payload?.cost_per_play,
      arcade_id: payload?.arcade_id,
      ip_address: payload?.ip_address,
      secret_key: payload?.secret_key
    })
  });

export const updateMachineStatusRequest = (token, machineId, payload) =>
  apiRequest(`/manager/${encodeURIComponent(machineId)}/status`, {
    method: 'PATCH',
    token,
    data: compactPayload({
      new_status: payload?.new_status
    })
  });

export const createArcadeRequest = (token, payload) =>
  tryRequestVariants([
    () => apiRequest('/admin/create-arcade', {
      method: 'POST',
      token,
      data: compactPayload({
        ...payload,
        name: payload?.name,
        location: payload?.location,
        arcade_name: payload?.name,
        arcade_location: payload?.location
      })
    }),
    () => apiRequest('/admin/create-arcade', {
      method: 'POST',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: compactPayload({
        name: payload?.name,
        location: payload?.location,
        arcade_name: payload?.name,
        arcade_location: payload?.location
      })
    }),
    () => apiRequest(`/admin/create-arcade${toQueryString(compactPayload({
      name: payload?.name,
      location: payload?.location,
      arcade_name: payload?.name,
      arcade_location: payload?.location
    }))}`, {
      method: 'POST',
      token
    })
  ]);

export const createManagerRequest = (token, payload) =>
  tryRequestVariants([
    () => apiRequest('/admin/create_manager', {
      method: 'POST',
      token,
      data: compactPayload(payload)
    }),
    () => apiRequest('/admin/create_manager', {
      method: 'POST',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: compactPayload(payload)
    }),
    () => apiRequest(`/admin/create_manager${toQueryString(compactPayload(payload))}`, {
      method: 'POST',
      token
    })
  ]);

export const getManagerDetailsRequest = (token, params) =>
  apiRequest(`/admin/manager_details${toQueryString(params)}`, {
    token
  });

export const updateAdminPasswordRequest = (token, payload) =>
  apiRequest(`/admin/update-password${toQueryString(compactPayload(payload))}`, {
    method: 'POST',
    token
  });

export const updateAdminUsernameRequest = (token, payload) =>
  apiRequest(`/admin/update-username${toQueryString(compactPayload(payload))}`, {
    method: 'POST',
    token
  });

export const viewArcadesRequest = (token) =>
  apiRequest('/admin/view-arcades', {
    token
  });

export const updateArcadeRequest = (token, payload) => {
  const normalizedPayload = compactPayload({
    ...payload,
    name: payload?.name,
    location: payload?.location,
    arcade_name: payload?.name,
    arcade_location: payload?.location
  });
  const arcadeId = payload?.arcade_id;

  return tryRequestVariants([
    () => apiRequest(`/admin/update-arcade${toQueryString({ arcade_id: arcadeId })}`, {
      method: 'PUT',
      token,
      data: normalizedPayload
    }),
    () => apiRequest(`/admin/update-arcade/${encodeURIComponent(arcadeId || '')}`, {
      method: 'PUT',
      token,
      data: normalizedPayload
    }),
    () => apiRequest(`/admin/update-arcade${toQueryString({ arcade_id: arcadeId })}`, {
      method: 'PUT',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: normalizedPayload
    }),
    () => apiRequest(`/admin/update-arcade/${encodeURIComponent(arcadeId || '')}`, {
      method: 'PUT',
      token,
      form: true,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      data: normalizedPayload
    })
  ]);
};

export const deleteManagerRequest = (token, payload) =>
  apiRequest(
    `/admin/delete-manager/${encodeURIComponent(payload?.manager_id || payload?.username || '')}${toQueryString(payload?.manager_id ? {} : { username: payload?.username })}`,
    {
      method: 'DELETE',
      token
    }
  );

export const updateManagerRequest = (token, payload) => {
  const managerId = payload?.manager_id;
  return apiRequest(`/admin/update-manager/${encodeURIComponent(managerId || '')}${toQueryString(compactPayload({
    username: payload?.username,
    phone_number: payload?.phone_number
  }))}`, {
    method: 'PUT',
    token
  });
};

export const setDiscountRequest = (token, payload) =>
  apiRequest(`/admin/set-discount/${encodeURIComponent(payload?.arcade_id || '')}${toQueryString({
    discount_percentage: payload?.discount_percentage
  })}`, {
    method: 'POST',
    token
  });

export const viewDiscountRequest = (token, arcadeId) =>
  apiRequest(`/admin/view-discount/${encodeURIComponent(arcadeId || '')}`, {
    token
  });

export const setSecretQuestionRequest = (token, payload) =>
  apiRequest(`/admin/set-secret-question${toQueryString(compactPayload(payload))}`, {
    method: 'POST',
    token
  });

export const verifySecretQuestionRequest = (payload) =>
  apiRequest(`/admin/forgot-password/verify-secret-question${toQueryString(compactPayload({
    username: payload?.username,
    secret_answer: payload?.secret_answer,
    new_password: payload?.new_password
  }))}`, {
    method: 'POST'
  });

export const getMachineDetailsRequest = (token, name) =>
  apiRequest(`/admin/machine_details${toQueryString({ name })}`, {
    token
  });

export const getAllMachinesRequest = (token, period = 'today') =>
  apiRequest(`/manager/machines/${encodeURIComponent(period)}`, {
    token
  });

export const getPunchHistoryRequest = (token, params) =>
  apiRequest(`/analytics/punch-history${toQueryString(params)}`, {
    token
  });

export const getRechargeHistoryRequest = (token, params) =>
  apiRequest(`/analytics/recharge-history${toQueryString(params)}`, {
    token
  });

export const getCardStatusRequest = (token, cardId) =>
  apiRequest(`/ops/card-status/${encodeURIComponent(cardId)}`, {
    token
  });

export const punchRequest = (payload) =>
  apiRequest('/ops/punch', {
    method: 'POST',
    data: payload
  });

export const heartbeatRequest = (token) =>
  apiRequest('/ops/heartscan', {
    method: 'POST',
    token
  });

export const getHomeRequest = () =>
  apiRequest('/', {});

export const getHealthRequest = () =>
  apiRequest('/health', {});

export const getDashboardSummaryRequest = (token, params) =>
  apiRequest(`/analytics/dashboard-summary${toQueryString(params)}`, {
    token
  });

export const getRevenueTrendsRequest = (token, params) =>
  apiRequest(`/analytics/revenue-trends${toQueryString(params)}`, {
    token
  });

export const getAnalyticsLogsRequest = (token, params) =>
  apiRequest(`/analytics/logs${toQueryString(params)}`, {
    token
  });


// ==================== NEW ARCADE MANAGEMENT ENDPOINTS ====================

export const getArcadeDetailsRequest = (token, arcadeId) =>
  apiRequest(`/admin/arcade/${encodeURIComponent(arcadeId)}`, {
    token
  });

export const getAllArcadesRequest = (token) =>
  apiRequest('/admin/arcades', {
    token
  });

export const updateArcadeDetailsRequest = (token, arcadeId, data) =>
  apiRequest(`/admin/arcade/${encodeURIComponent(arcadeId)}`, {
    method: 'PUT',
    token,
    data: compactPayload(data)
  });

export const deleteArcadeRequest = (token, arcadeId) =>
  apiRequest(`/admin/arcade/${encodeURIComponent(arcadeId)}`, {
    method: 'DELETE',
    token
  });

export const getStaffMembersRequest = (token, arcadeId) =>
  apiRequest(`/manager/staff${toQueryString({ arcade_id: arcadeId })}`, {
    token
  });

export const createStaffMemberRequest = (token, data) =>
  apiRequest('/manager/staff', {
    method: 'POST',
    token,
    data: compactPayload(data)
  });

export const updateStaffMemberRequest = (token, staffId, data) =>
  apiRequest(`/manager/staff/${encodeURIComponent(staffId)}`, {
    method: 'PUT',
    token,
    data: compactPayload(data)
  });

export const deleteStaffMemberRequest = (token, staffId) =>
  apiRequest(`/manager/staff/${encodeURIComponent(staffId)}`, {
    method: 'DELETE',
    token
  });

export const getSystemStatusRequest = (token) =>
  apiRequest('/admin/system-status', {
    token
  });

export const getDatabaseBackupRequest = (token) =>
  apiRequest('/admin/backup', {
    token
  });

export const restoreDatabaseRequest = (token, file) => {
  const formData = new FormData();
  formData.append('backup_file', file);
  return apiRequest('/admin/restore', {
    method: 'POST',
    token,
    form: true,
    data: formData
  });
};

export const getTokenStorageRequest = (token) =>
  apiRequest('/manager/token-storage', {
    token
  });

export const updateTokenStorageRequest = (token, data) =>
  apiRequest('/manager/token-storage', {
    method: 'PUT',
    token,
    data: compactPayload(data)
  });

export const getLowBalanceAlertRequest = (token, threshold = 100) =>
  apiRequest(`/manager/low-balance-alerts${toQueryString({ threshold })}`, {
    token
  });

export const blockCardRequest = (token, cardId, reason = 'Fraud detected') =>
  apiRequest(`/manager/cards/${encodeURIComponent(cardId)}/block`, {
    method: 'POST',
    token,
    data: { reason }
  });

export const unblockCardRequest = (token, cardId) =>
  apiRequest(`/manager/cards/${encodeURIComponent(cardId)}/unblock`, {
    method: 'POST',
    token
  });

export const getCardTransactionHistoryRequest = (token, cardId, limit = 50) =>
  apiRequest(`/manager/cards/${encodeURIComponent(cardId)}/history${toQueryString({ limit })}`, {
    token
  });

export const generateDailyReportRequest = (token, date) =>
  apiRequest(`/analytics/reports/daily${toQueryString({ date })}`, {
    token
  });

export const generateWeeklyReportRequest = (token, startDate, endDate) =>
  apiRequest(`/analytics/reports/weekly${toQueryString({ start_date: startDate, end_date: endDate })}`, {
    token
  });

export const generateMonthlyReportRequest = (token, year, month) =>
  apiRequest(`/analytics/reports/monthly${toQueryString({ year, month })}`, {
    token
  });

export const exportDataRequest = (token, format = 'csv') =>
  apiRequest(`/analytics/export${toQueryString({ format })}`, {
    token
  });

export const updateAdminProfileRequest = (token, data) =>
  apiRequest('/admin/profile', {
    method: 'PUT',
    token,
    data: compactPayload(data)
  });

export const changeAdminPasswordRequest = (token, currentPassword, newPassword) =>
  apiRequest('/admin/change-password', {
    method: 'POST',
    token,
    data: {
      current_password: currentPassword,
      new_password: newPassword
    }
  });

export const getActivityLogsRequest = (token, params = {}) =>
  apiRequest(`/admin/activity-logs${toQueryString(compactPayload(params))}`, {
    token
  });

export const clearActivityLogsRequest = (token, olderThanDays = 30) =>
  apiRequest(`/admin/activity-logs/clear${toQueryString({ older_than_days: olderThanDays })}`, {
    method: 'DELETE',
    token
  });

export const pingMachineRequest = (token, machineId) =>
  apiRequest(`/manager/machines/${encodeURIComponent(machineId)}/ping`, {
    method: 'POST',
    token
  });

export const resetMachineRequest = (token, machineId) =>
  apiRequest(`/manager/machines/${encodeURIComponent(machineId)}/reset`, {
    method: 'POST',
    token
  });

export const getMachineUsageStatsRequest = (token, machineId, period = 'day') =>
  apiRequest(`/manager/machines/${encodeURIComponent(machineId)}/usage${toQueryString({ period })}`, {
    token
  });

// ============== SUPER ADMIN & ADMIN OPERATIONS ==============

export const updatePasswordWithOldRequest = (token, oldPassword, newPassword) =>
  apiRequest(`/admin/update-password-with-old${toQueryString({ old_password: oldPassword, new_password: newPassword })}`, {
    method: 'POST',
    token
  });

export const getSecretQuestionRequest = async (username) => {
  try {
    const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
    const response = await fetch(`${API_BASE_URL}/admin/forgot-password/get-secret-question/${encodeURIComponent(username)}`, {
      method: 'GET'
    });
    
    if (!response.ok) {
      throw new Error('Failed to fetch secret question');
    }
    
    // Try to read as text first (for plain string responses)
    const text = await response.text();
    try {
      // If it's JSON, parse it
      const json = JSON.parse(text);
      // If json is a string, return it, else check for common fields
      if (typeof json === 'string') return json;
      if (json.secret_question) return json.secret_question;
      if (json.question) return json.question;
      return text;
    } catch {
      // If not JSON, return as plain text
      return text;
    }
  } catch (err) {
    console.error('Error in getSecretQuestionRequest:', err);
    throw err;
  }
};

export const verifyRecoveryKeyRequest = (username, recoveryKey, newPassword) =>
  apiRequest('/forgot-password/verify-recovery-key', {
    method: 'POST',
    data: {
      username,
      recovery_key: recoveryKey,
      new_password: newPassword
    }
  });



export const generateRecoveryKeyRequest = (token, adminUsername, recoveryKeys) =>
  apiRequest('/super-admin/generate-recovery-key', {
    method: 'POST',
    token,
    data: {
      admin_username: adminUsername,
      recovery_keys: recoveryKeys
    }
  });

export const createAdminRequest = (token, username, password, phoneNumber) =>
  apiRequest('/super-admin/create-admin', {
    method: 'POST',
    token,
    data: {
      username,
      password,
      phone_number: phoneNumber
    }
  });

export const viewAdminRecoveryKeyRequest = (token, adminUsername) =>
  apiRequest(`/super-admin/view-key/${encodeURIComponent(adminUsername)}`, {
    token
  });

export const superAdminChangePasswordRequest = (token, oldPassword, newPassword) =>
  apiRequest('/super-admin/change-password', {
    method: 'POST',
    token,
    data: {
      old_password: oldPassword,
      new_password: newPassword
    }
  });

export const patchManagerMachineRequest = (token, machineId, { status, cost }) =>
  apiRequest(`/manager/${encodeURIComponent(machineId)}${toQueryString(compactPayload({ status, cost }))}`, {
    method: 'PATCH',
    token
  });

export const deleteAdminMachineRequest = (token, machineId) =>
  apiRequest(`/admin/${encodeURIComponent(machineId)}`, {
    method: 'DELETE',
    token
  });

export { API_BASE_URL };

