import React from 'react';
import { useApp } from '../context/AppContext';
import {
  CreditCard,
  Gamepad2,
  DollarSign,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  RefreshCcw
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { useNavigate } from 'react-router-dom';

const ManagerDashboardHome = () => {
  const { inventory, machines, logs, alerts, revenueTrends, dashboardSummary, updateAnalytics } = useApp();
  const navigate = useNavigate();
  const [period, setPeriod] = React.useState('day');

  React.useEffect(() => {
    updateAnalytics(period);
  }, [period, updateAnalytics]);

  const handlePeriodChange = (e) => {
    const newPeriod = e.target.value;
    setPeriod(newPeriod);
  };

  const totalCards = dashboardSummary?.total_cards ?? inventory.length;
  const activeMachines = dashboardSummary?.active_machines ?? machines.filter((m) => m.status === 'ACTIVE' || m.status === 'BUSY').length;
  const totalMachines = dashboardSummary?.total_machines ?? machines.length;
  const totalRevenue = dashboardSummary?.total_revenue ?? dashboardSummary?.today_revenue ?? machines.reduce((sum, m) => sum + (m.revenueToday || 0), 0);

  const chartData = revenueTrends.length > 0 ? revenueTrends : [
    { name: '10 AM', value: 4000 },
    { name: '11 AM', value: 3000 },
    { name: '12 PM', value: 2000 },
    { name: '1 PM', value: 2780 },
    { name: '2 PM', value: 1890 },
    { name: '3 PM', value: 2390 },
    { name: '4 PM', value: 3490 }
  ];

  const formatRevenue = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`;

  const StatCard = ({ title, value, subtext, icon: Icon, color, trend }) => (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex justify-between items-start">
      <div>
        <p className="text-gray-500 text-base font-medium">{title}</p>
        <h3 className="text-2xl font-bold text-gray-900 mt-2">{value}</h3>
        <div className="flex items-center mt-2 space-x-2">
          {trend === 'up' ? (
            <span className="text-green-500 text-sm font-bold flex items-center bg-green-50 px-2 py-0.5 rounded-full">
              <ArrowUpRight size={12} className="mr-1" /> +12%
            </span>
          ) : (
            <span className="text-red-500 text-sm font-bold flex items-center bg-red-50 px-2 py-0.5 rounded-full">
              <ArrowDownRight size={12} className="mr-1" /> -2%
            </span>
          )}
          <span className="text-gray-400 text-sm">{subtext}</span>
        </div>
      </div>
      <div className={`p-3 rounded-lg ${color} text-white`}>
        <Icon size={24} />
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Admin Dashboard Overview</h1>
          <p className="text-gray-500">Welcome back, Admin. Here's what's happening today.</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={() => navigate('/admin/storage', { state: { openModal: true } })}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors font-medium shadow-sm"
          >
            <Plus size={18} />
            <span>New Card</span>
          </button>
          <button
            onClick={() => navigate('/admin/refunds')}
            className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors font-medium"
          >
            <RefreshCcw size={18} />
            <span>Refunds</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Revenue"
          value={formatRevenue(totalRevenue)}
          subtext="vs yesterday"
          icon={DollarSign}
          color="bg-green-500"
          trend="up"
        />
        <StatCard
          title="Active Machines"
          value={`${activeMachines} / ${totalMachines}`}
          subtext="Online now"
          icon={Gamepad2}
          color="bg-blue-500"
          trend="up"
        />
        <StatCard
          title="Total Cards"
          value={totalCards}
          subtext="Registered users"
          icon={CreditCard}
          color="bg-purple-500"
          trend="up"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800 flex items-center">
              <TrendingUp className="mr-2 text-indigo-600" size={20} />
              Revenue Trends
            </h3>
            <select
              value={period}
              onChange={handlePeriodChange}
              className="bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-lg p-2 outline-none"
            >
              <option value="hour">Hourly</option>
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
            </select>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} tickFormatter={(value) => formatRevenue(value)} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e5e7eb', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                  itemStyle={{ color: '#4f46e5', fontWeight: 'bold' }}
                />
                <Area type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorValue)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-extrabold text-gray-800 tracking-tight">Alerts</h3>
              {alerts.length > 0 && (
                <span className="px-2 py-0.5 bg-red-100 text-red-600 text-xs font-bold rounded-full animate-pulse">
                  {alerts.length} NEW
                </span>
              )}
            </div>
            <div className="space-y-3">
              {alerts.length === 0 ? (
                <div className="p-8 text-center bg-green-50 rounded-xl border border-green-100">
                  <Activity className="mx-auto mb-2 text-green-400" size={24} />
                  <p className="text-sm font-bold text-green-700">All systems operational</p>
                  <p className="text-xs text-green-600 mt-1">No pending alerts</p>
                </div>
              ) : (
                alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`flex items-center justify-between p-4 rounded-xl border transition-all hover:scale-[1.02] ${
                      alert.type === 'blocked_cards'
                        ? 'bg-red-50 border-red-100'
                        : 'bg-orange-50 border-orange-100'
                    }`}
                  >
                    <span className="text-sm font-bold text-gray-800">
                      {alert.type === 'blocked_cards' ? alert.message : alert.name}
                    </span>
                    <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                      alert.type === 'blocked_cards'
                        ? 'bg-red-200 text-red-700'
                        : alert.status === 'BUSY'
                          ? 'bg-blue-200 text-blue-700'
                          : alert.status === 'MAINTENANCE'
                            ? 'bg-orange-200 text-orange-700'
                            : 'bg-yellow-200 text-yellow-700'
                    }`}>
                      {alert.type === 'blocked_cards' ? alert.count : alert.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-6">Recent Activity</h3>
            <div className="space-y-6">
              {(() => {
                const filteredLogs = logs.filter(log => 
                  !log.message?.toLowerCase().includes('logged in') && 
                  !log.message?.toLowerCase().includes('logged out')
                );
                if (filteredLogs.length === 0) {
                  return <p className="text-gray-500 text-sm text-center py-4">No recent activity.</p>;
                }
                return filteredLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-start space-x-3">
                    <div className={`w-2 h-2 mt-2 rounded-full flex-shrink-0 ${
                      log.type === 'ERROR' ? 'bg-red-500' :
                      log.type === 'WARNING' ? 'bg-amber-500' :
                      log.type === 'SUCCESS' ? 'bg-green-500' : 'bg-indigo-500'
                    }`}></div>
                    <div>
                      <p className="text-base text-gray-800 font-medium">{log.message}</p>
                      <p className="text-sm text-gray-500">
                        <span className="font-semibold text-indigo-600">{log.operator || 'System'}</span> | {log.time}
                      </p>
                    </div>
                  </div>
                ));
              })()}
            </div>
            <button
              onClick={() => navigate('/admin/logs')}
              className="w-full mt-6 py-2 text-sm text-indigo-600 font-medium hover:bg-indigo-50 rounded-lg transition-colors"
            >
              View All Activity
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManagerDashboardHome;
