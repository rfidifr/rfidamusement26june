import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Users, Activity, TrendingUp, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

const StatCard = ({ title, value, subtext, icon: Icon, color }) => (
  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex justify-between items-start">
    <div>
      <p className="text-gray-500 text-base font-medium">{title}</p>
      <h3 className="text-2xl font-bold text-gray-900 mt-2">{value}</h3>
      <div className="flex items-center mt-2 space-x-2">
        <span className="text-green-500 text-sm font-bold flex items-center bg-green-50 px-2 py-0.5 rounded-full">
          <ArrowUpRight size={12} className="mr-1" /> +12%
        </span>
        <span className="text-gray-400 text-sm">{subtext}</span>
      </div>
    </div>
    <div className={`p-3 rounded-lg ${color}`}>
      <Icon className="w-6 h-6 text-white" />
    </div>
  </div>
);

const DashboardHome = () => {
  const navigate = useNavigate();
  const { inventory, machines, logs, revenueTrends, dashboardSummary, updateAnalytics } = useApp();
  const [period, setPeriod] = React.useState('day');

  React.useEffect(() => {
    updateAnalytics(period);
  }, [period, updateAnalytics]);

  const totalRevenue = dashboardSummary?.total_revenue ?? dashboardSummary?.today_revenue ?? machines.reduce((sum, machine) => sum + (machine.revenueToday || 0), 0);
  const activeCards = dashboardSummary?.active_cards ?? inventory.filter((card) => card.status === 'ACTIVE').length;
  const activePlayers = dashboardSummary?.active_players ?? machines.filter((machine) => machine.status === 'BUSY').length;

  const handlePeriodChange = (e) => {
    const nextPeriod = e.target.value;
    setPeriod(nextPeriod);
  };

  const chartData = revenueTrends.length > 0 ? revenueTrends : [
    { name: '10 AM', value: 400 },
    { name: '11 AM', value: 300 },
    { name: '12 PM', value: 550 },
    { name: '1 PM', value: 800 },
    { name: '2 PM', value: 600 },
    { name: '3 PM', value: 950 },
    { name: '4 PM', value: 1200 }
  ];

  const formatRevenue = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Employee Dashboard Overview</h1>
          <p className="text-gray-500">Welcome back! Monitor operations and activity below.</p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={() => navigate('/employee/storage', { state: { openModal: 'create' } })}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors font-medium shadow-sm"
          >
            New Card
          </button>
          <button
            onClick={() => navigate('/employee/refunds')}
            className="bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors font-medium"
          >
            Refund
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <StatCard
          title="Today's Revenue"
          value={formatRevenue(totalRevenue)}
          subtext="+12% from yesterday"
          icon={Activity}
          color="bg-blue-600"
        />
        <StatCard
          title="Active Cards"
          value={activeCards}
          subtext="Total active in system"
          icon={CreditCard}
          color="bg-purple-600"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="employeeRevenueFill" x1="0" y1="0" x2="0" y2="1">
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
                <Area type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#employeeRevenueFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6">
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
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardHome;
