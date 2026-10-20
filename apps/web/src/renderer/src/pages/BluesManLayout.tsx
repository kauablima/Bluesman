import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import '../assets/dashboard.css'

function BluesManLayout(): React.JSX.Element {
  const location = useLocation()
  const isDashboard = location.pathname === '/dashboard'

  return (
    <div className={isDashboard ? 'dashboard-container' : 'newscore-container'}>
      <Sidebar />

      <main className={isDashboard ? 'dashboard-main' : 'newscore-main'}>
        <Outlet />
      </main>
    </div>
  )
}

export default BluesManLayout
