import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FiHome, FiShoppingCart, FiPackage, FiFileText, FiBriefcase, FiBox, FiMenu, FiX, FiLogOut, FiUser, FiTrendingUp, FiUsers, FiMaximize, FiMinimize, FiTruck, FiChevronsLeft, FiChevronsRight } from 'react-icons/fi';

const ownerNavigation = [
  { name: 'Dashboard', href: '/', icon: FiHome },
  { name: 'Analytics', href: '/analytics', icon: FiTrendingUp },
  { name: 'Outward analytics', href: '/sales', icon: FiShoppingCart },
  { name: 'Stocks', href: '/products', icon: FiPackage },
  { name: 'Inwards', href: '/inwards', icon: FiTruck },
  { name: 'Outwards', href: '/invoices', icon: FiFileText },
  { name: 'Inventory', href: '/inventory', icon: FiBox },
  { name: 'Departments', href: '/departments', icon: FiBriefcase },
  { name: 'Staff', href: '/staff', icon: FiUsers },
];

const managerNavigation = [
  { name: 'Dashboard', href: '/', icon: FiHome },
  { name: 'Issue', href: '/billing', icon: FiShoppingCart },
  { name: 'Stocks', href: '/products', icon: FiPackage },
  { name: 'Inwards', href: '/inwards', icon: FiTruck },
  { name: 'Outwards', href: '/invoices', icon: FiFileText },
  { name: 'Departments', href: '/departments', icon: FiBriefcase },
  { name: 'Inventory', href: '/inventory', icon: FiBox },
];

const MainLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  
  const getNavigationByRole = (role) => {
    switch (role) {
      case 'owner':
        return ownerNavigation;
      case 'manager':
        return managerNavigation;
      case 'cashier':
        return cashierNavigation;
      case 'worker':
        return workerNavigation;
      default:
        return workerNavigation;
    }
  };
  
  const navigation = getNavigationByRole(user?.role);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  const handleFullscreenChange = () => {
    setIsFullscreen(!!document.fullscreenElement);
  };

  useEffect(() => {
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-gray-600 bg-opacity-75 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 overflow-hidden bg-white shadow-lg transform transition-[width,transform] duration-300 ease-in-out lg:translate-x-0 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex flex-col h-full min-h-0">

          {/* Logo */}
          <div className="flex-shrink-0 flex items-center justify-between h-16 px-4 border-b border-gray-200">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 ml-2 rounded-lg overflow-hidden flex items-center justify-center">
                <img
                  src="/logo.png"
                  alt="BMS Logo"
                  className="w-full h-full object-contain"
                />              
              </div>
              <div
                className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width,transform] duration-300 ease-in-out ${
                  collapsed
                    ? 'lg:max-w-0 lg:-translate-x-2 lg:opacity-0'
                    : 'lg:max-w-40 lg:translate-x-0 lg:opacity-100'
                }`}
              >
                <h1 className="text-black font-bold text-lg">IMS</h1>
                <p className="text-gray-800 text-xs capitalize">{user?.role} Dashboard</p>
              </div>
            </div>

            <button
              className="lg:hidden p-2 rounded-md text-gray-500 hover:text-gray-600 hover:bg-gray-100"
              onClick={() => setSidebarOpen(false)}
            >
              <FiX className="w-6 h-6" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 min-h-0 px-2 py-4 space-y-1 overflow-y-auto lg:flex lg:flex-col">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                title={item.name}
                className={({ isActive }) =>
                  `flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors ${
                    collapsed ? 'lg:justify-center lg:px-0' : ''
                  } ${
                    isActive
                      ? 'bg-gray-200 text-black'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <item.icon
                  className={`w-5 h-5 flex-shrink-0 transition-[margin] duration-300 ${
                    collapsed ? 'mr-3 lg:mr-0' : 'mr-3'
                  }`}
                />
                <span
                  className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width,transform] duration-300 ease-in-out ${
                    collapsed
                      ? 'lg:max-w-0 lg:-translate-x-2 lg:opacity-0'
                      : 'lg:max-w-40 lg:translate-x-0 lg:opacity-100'
                  }`}
                >
                  {item.name}
                </span>
              </NavLink>
            ))}
            {/* Clicking the empty area below the menu collapses/expands the sidebar (desktop) */}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex flex-1 w-full items-end justify-center pb-2 text-white hover:text-gray-300 transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <FiChevronsRight className="w-5 h-5" /> : <FiChevronsLeft className="w-5 h-5" />}
            </button>
          </nav>

          {/* User section - always at bottom */}
          <div className="flex-shrink-0 border-t border-gray-200 p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                  <FiUser className="w-5 h-5 text-black" />
                </div>
              </div>

              <div
                className={`ml-3 flex-1 min-w-0 overflow-hidden whitespace-nowrap transition-[opacity,max-width,transform] duration-300 ease-in-out ${
                  collapsed
                    ? 'lg:max-w-0 lg:-translate-x-2 lg:opacity-0'
                    : 'lg:max-w-40 lg:translate-x-0 lg:opacity-100'
                }`}
              >
                <p className="text-sm font-medium text-gray-700 truncate">
                  {user?.full_name || 'User'}
                </p>
                <p className="text-xs text-gray-500 capitalize">
                  {user?.role}
                </p>
              </div>

              {!collapsed && <button
                onClick={handleLogout}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg"
                title="Logout"
              >
                <FiLogOut className="w-5 h-5" />
              </button>}
            </div>
          </div>

        </div>
      </aside>

      {/* Main content */}
      <div className={`transition-[padding] duration-300 ease-in-out ${collapsed ? 'lg:pl-20' : 'lg:pl-64'}`}>
        {/* Top navbar */}
        <header className="sticky top-0 z-30 bg-white shadow-sm">
          <div className="flex items-center justify-between h-16 px-4">
            <div className="flex items-center space-x-4">
              <button
                className="lg:hidden p-2 rounded-md text-gray-500 hover:text-gray-600 hover:bg-gray-100"
                onClick={() => setSidebarOpen(true)}
              >
                <FiMenu className="w-6 h-6" />
              </button>

              <h1 className="text-lg font-semibold text-gray-800 lg:hidden capitalize">{user?.role} Dashboard</h1>
            </div>

            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-md text-gray-500 hover:text-gray-600 hover:bg-gray-100 transition-colors"
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            >
              {isFullscreen ? <FiMinimize className="w-5 h-5" /> : <FiMaximize className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MainLayout;
