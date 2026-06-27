import React, { useState } from 'react';
import { Gamepad2, Plus, MonitorPlay, Wifi, WifiOff, AlertTriangle, Edit, Trash2, X, Search, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { heartbeatRequest } from '../lib/api';

const ManagerMachines = () => {
  const { machines, updateMachine, deleteMachine, createManagedMachine, updateManagedMachineStatus, syncMachineDetails, user, patchManagedMachine, deleteManagedMachine } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' or 'edit'
  const [formData, setFormData] = useState({ id: '', name: '', type: 'Arcade', status: 'ACTIVE', remark: '', price: 10, arcadeId: '', ipAddress: '', secretKey: '' });
  const [error, setError] = useState('');
  const [revenueView, setRevenueView] = useState('DAILY'); // DAILY | MONTH | YEAR
  const [isScanning, setIsScanning] = useState(false);
  const [heartbeatResult, setHeartbeatResult] = useState(null);
  const [opsError, setOpsError] = useState('');
  const [scanResults, setScanResults] = useState(null);

  const defaultArcadeId = user?.arcadeId || '';

  const handleScan = async () => {
    setIsScanning(true);
    setError('');
    try {
      const result = await heartbeatRequest(user?.token);
      setScanResults(result);
      // If result contains devices, we could auto-fill or show a list.
      // For now, let's just log it or show it in the UI.
      if (result && Array.isArray(result.devices) && result.devices.length > 0) {
        // Auto-fill first device if creation mode and fields are empty
        const dev = result.devices[0];
        if (modalMode === 'create' && !formData.id) {
          setFormData(prev => ({
            ...prev,
            id: dev.id || prev.id,
            ipAddress: dev.ip || dev.ip_address || prev.ipAddress
          }));
        }
      }
    } catch (err) {
      setError('Scan failed: ' + (err.message || 'Check connection'));
    } finally {
      setIsScanning(false);
    }
  };

  const filteredMachines = machines.filter(m => 
    m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(m.arcadeId || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusColor = (status) => {
    switch (status) {
      case 'ONLINE':
      case 'ACTIVE': return 'bg-green-900/50 text-green-400 border-green-900';
      case 'BUSY':
      case 'busy': return 'bg-blue-900/50 text-blue-400 border-blue-900';
      case 'OFFLINE':
      case 'MAINTENANCE':
      case 'Maintenance': return 'bg-amber-900/50 text-amber-400 border-amber-900';
      case 'EXPIRED': return 'bg-red-900/50 text-red-400 border-red-900';
      case 'DELETED': return 'bg-gray-700/50 text-gray-400 border-gray-600';
      default: return 'bg-gray-800 text-gray-400 border-gray-700';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'ONLINE':
      case 'ACTIVE': return <Wifi size={14} className="mr-1" />;
      case 'BUSY':
      case 'busy': return <MonitorPlay size={14} className="mr-1" />;
      case 'OFFLINE':
      case 'MAINTENANCE':
      case 'Maintenance': return <AlertTriangle size={14} className="mr-1" />;
      case 'EXPIRED': return <AlertTriangle size={14} className="mr-1" />;
      case 'DELETED': return <Trash2 size={14} className="mr-1" />;
      default: return null;
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm(`Are you sure you want to remove machine ${id}?`)) {
      try {
        await deleteManagedMachine(id);
      } catch (err) {
        setError(err.message || 'Failed to delete machine');
      }
    }
  };

  const openCreateModal = () => {
    setModalMode('create');
    setFormData({ id: '', name: '', type: 'Arcade', status: 'ACTIVE', remark: '', price: 10, arcadeId: defaultArcadeId, ipAddress: '' });
    setError('');
    setIsModalOpen(true);
  };

  const openEditModal = async (machine) => {
    let nextMachine = machine;
    try {
      nextMachine = await syncMachineDetails(machine.name, machine);
    } catch {
      // If backend sync is unavailable here, keep the locally cached values.
    }

    setModalMode('edit');
    setFormData({ 
      id: nextMachine.id, 
      name: nextMachine.name, 
      type: nextMachine.type, 
      status: nextMachine.status,
      remark: nextMachine.remark || '',
      price: nextMachine.price ?? 10,
      arcadeId: nextMachine.arcadeId || defaultArcadeId,
      ipAddress: nextMachine.ipAddress || ''
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.id.trim()) return setError('Machine ID is required');
    if (!formData.name.trim()) return setError('Machine name is required');
    
    if (modalMode === 'create') {
      if (!formData.arcadeId.trim()) return setError('Arcade ID is required');
      if (!formData.ipAddress.trim()) return setError('IP Address is required');
    }
    try {
      if (modalMode === 'create') {
        if (machines.some(m => m.id === formData.id)) {
          return setError('Machine ID already exists!');
        }
        await createManagedMachine({
          ...formData,
          price: Number(formData.price),
          remark: formData.remark.trim() || '',
          lastPing: 'Just now',
          revenueToday: 0,
          revenueMonth: 0,
          revenueYear: 0
        });
      } else {
        const existing = machines.find(m => m.id === formData.id);
        const nextMachine = {
          ...existing,
          ...formData,
          price: Number(formData.price),
          remark: formData.remark.trim() || ''
        };

        await patchManagedMachine(existing.id, {
          status: formData.status,
          cost: String(formData.price)
        });

        updateMachine(nextMachine);
      }
      setIsModalOpen(false);
    } catch (err) {
      setError(err.message || 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Machines Management</h2>
          <p className="text-gray-500">Monitor and configure arcade machines.</p>
        </div>
        <div className="flex space-x-3">
          <button
            type="button"
            onClick={async () => {
              try {
                setOpsError('');
                const result = await heartbeatRequest(user?.token);
                setHeartbeatResult(result);
                const message = typeof result === 'string' ? result : result?.message;
                if (message) {
                  alert(message);
                }
              } catch (error) {
                setOpsError(error.message || 'Unable to send checkpoint');
                alert('Heartscan failed: ' + (error.message || 'Check connection'));
              }
            }}
            className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors font-bold shadow-md"
          >
            <RefreshCw size={20} className={isScanning ? 'animate-spin' : ''} />
            <span>Heartscan</span>
          </button>
          <button 
            onClick={openCreateModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors font-bold shadow-md"
          >
            <Plus size={20} />
            <span>Add Machine</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
        <input 
          type="text" 
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          placeholder="Search machines..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-gray-500 text-xs font-medium uppercase">Total Machines</p>
          <h3 className="text-2xl font-bold text-gray-900 mt-1">{machines.length}</h3>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-gray-500 text-xs font-medium uppercase">Online</p>
          <h3 className="text-2xl font-bold text-green-600 mt-1">
            {machines.filter(m => m.status === 'ONLINE' || m.status === 'ACTIVE').length}
          </h3>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-gray-500 text-xs font-medium uppercase">Busy</p>
          <h3 className="text-2xl font-bold text-blue-600 mt-1">
            {machines.filter(m => m.status === 'busy').length}
          </h3>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-gray-500 text-xs font-medium uppercase">Offline</p>
          <h3 className="text-2xl font-bold text-amber-600 mt-1">
            {machines.filter(m => m.status === 'OFFLINE' || m.status === 'MAINTENANCE' || m.status === 'Maintenance').length}
          </h3>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <p className="text-gray-500 text-xs font-medium uppercase">Expired</p>
          <h3 className="text-2xl font-bold text-red-600 mt-1">
            {machines.filter(m => m.status === 'EXPIRED').length}
          </h3>
        </div>
      </div>

      {/* Machines List (Dark Theme) */}
      <div className="bg-black text-white rounded-xl p-6 shadow-lg overflow-hidden">
        <div className="flex items-center justify-end mb-4">
          <label className="text-sm text-gray-400 mr-2">Revenue View</label>
          <select
            value={revenueView}
            onChange={(e) => setRevenueView(e.target.value)}
            className="px-3 py-1 rounded-lg bg-gray-800 border border-gray-700 text-gray-200 text-sm"
          >
            <option value="DAILY">Daily</option>
            <option value="MONTH">Month</option>
            <option value="YEAR">Year</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="pb-4 font-bold text-lg">ID</th>
                <th className="pb-4 font-bold text-lg">NAME</th>
                <th className="pb-4 font-bold text-lg">ARCADEID</th>
                <th className="pb-4 font-bold text-lg">STATUS</th>
                <th className="pb-4 font-bold text-lg">COST</th>
                <th className="pb-4 font-bold text-lg">REVENUE</th>
                <th className="pb-4 font-bold text-lg">LAST PING</th>
                <th className="pb-4 font-bold text-lg text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filteredMachines.map((machine) => (
                <tr key={machine.id} className="group hover:bg-gray-900 transition-colors">
                  <td className="py-4 text-lg font-mono">{machine.id}</td>
                  <td className="py-4">
                    <div className="flex items-center">
                      <div className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center mr-3 text-indigo-400">
                        <Gamepad2 size={20} />
                      </div>
                      <div>
                        <div className="font-bold text-white">{machine.name}</div>
                        <div className="text-xs text-gray-400">{machine.type}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 text-sm text-gray-300 font-mono">{machine.arcadeId || '-'}</td>
                  <td className="py-4">
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(machine.status)}`}>
                      {getStatusIcon(machine.status)}
                      {machine.status}
                    </span>
                  </td>
                  <td className="py-4 font-bold text-white">
                    {Number(machine.price ?? 0).toLocaleString('en-IN')} <span className="text-xs text-gray-500 font-normal">tokens</span>
                  </td>
                  <td className="py-4 font-bold text-white">
                    {Number(revenueView === 'DAILY' ? (machine.revenueToday || 0) : revenueView === 'MONTH' ? (machine.revenueMonth || 0) : (machine.revenueYear || 0)).toLocaleString('en-IN')} <span className="text-xs text-gray-500 font-normal">tokens</span>
                  </td>
                  <td className="py-4 text-sm text-gray-400">{machine.lastPing}</td>
                  <td className="py-4 text-right">
                    <div className="flex items-center justify-end space-x-2">
                      <button 
                        onClick={() => openEditModal(machine)}
                        className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-lg transition-colors" 
                        title="Edit"
                      >
                        <Edit size={18} />
                      </button>
                      <button 
                        onClick={() => handleDelete(machine.id)}
                        className="bg-red-600 hover:bg-red-700 text-white p-2 rounded-lg transition-colors" 
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredMachines.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              No machines found matching your search.
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Machine Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-xl font-bold text-gray-900">
                {modalMode === 'create' ? 'Add New Machine' : 'Edit Machine'}
              </h3>
              <div className="flex items-center space-x-2">
                {modalMode === 'create' && (
                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={isScanning}
                    className="flex items-center space-x-1 px-3 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg text-xs font-bold hover:bg-green-100 disabled:opacity-50 transition-colors"
                    title="Scan network for new machine nodes"
                  >
                    <RefreshCw size={14} className={isScanning ? 'animate-spin' : ''} />
                    <span>{isScanning ? 'Scanning...' : 'Heartscan'}</span>
                  </button>
                )}
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X size={24} />
                </button>
              </div>
            </div>
            
            <form onSubmit={handleSubmit} className="p-8 space-y-4 overflow-y-auto max-h-[calc(90vh-88px)]">
              {scanResults && scanResults.devices && scanResults.devices.length > 0 && modalMode === 'create' && (
                <div className="bg-green-50 border border-green-100 p-3 rounded-xl mb-2">
                  <p className="text-[10px] font-bold text-green-800 uppercase tracking-wider mb-2">Discovered Nodes ({scanResults.devices.length})</p>
                  <div className="flex flex-wrap gap-2">
                    {scanResults.devices.map((dev, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, id: dev.id, ipAddress: dev.ip || dev.ip_address }))}
                        className="px-2 py-1 bg-white border border-green-200 rounded text-[10px] font-mono hover:border-green-500 transition-colors"
                      >
                        {dev.id} ({dev.ip || dev.ip_address})
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Machine ID</label>
                <input 
                  type="text" 
                  required
                  disabled={modalMode === 'edit'}
                  className={`w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none ${
                    modalMode === 'edit' ? 'bg-gray-100 text-gray-500' : ''
                  }`}
                  placeholder="e.g. M-001"
                  value={formData.id}
                  onChange={(e) => setFormData({...formData, id: e.target.value})}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Machine Name</label>
                <input 
                  type="text" 
                  required
                  className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="e.g. Street Fighter 6"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                />
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select 
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value})}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="busy">Busy</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="EXPIRED">Expired</option>
                  </select>
                </div>
              </div>

              {/* Only show Arcade ID, IP Address, and Secret Key in create mode */}
              {modalMode === 'create' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Arcade ID</label>
                      <input 
                        type="text" 
                        className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                        value={formData.arcadeId}
                        onChange={(e) => setFormData({...formData, arcadeId: e.target.value})}
                        placeholder="e.g. ARC-001"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">IP Address</label>
                      <input 
                        type="text" 
                        className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                        value={formData.ipAddress}
                        onChange={(e) => setFormData({...formData, ipAddress: e.target.value})}
                        placeholder="192.168.1.10"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Secret Key</label>
                    <input 
                      type="text" 
                      required
                      className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      value={formData.secretKey}
                      onChange={(e) => setFormData({...formData, secretKey: e.target.value})}
                      placeholder="Enter secret key"
                    />
                  </div>
                </>
              )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Price (Tokens)</label>
                  <input 
                    type="number" 
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    value={formData.price}
                    onChange={(e) => setFormData({...formData, price: e.target.value})}
                    placeholder="10"
                  />
                </div>

              {error && <p className="text-red-500 text-sm">{error}</p>}

              <button 
                type="submit" 
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-bold flex items-center justify-center space-x-2"
              >
                {modalMode === 'create' ? <Plus size={20} /> : <Edit size={20} />}
                <span>{modalMode === 'create' ? 'Add Machine' : 'Save Changes'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManagerMachines;
