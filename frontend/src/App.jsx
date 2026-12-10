import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './toast.jsx';
import { useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import Room from './pages/Room.jsx';
import Auth from './pages/Auth.jsx';
import ListingForm from './pages/ListingForm.jsx';
import Account from './pages/Account.jsx';
import Chat from './pages/Chat.jsx';
import Moderation from './pages/Moderation.jsx';
import Users from './pages/Users.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-slate-500">Загрузка…</div>;
  }
  if (!user) return <Navigate to="/signin" replace />;
  return children;
}

function StaffOnly({ children }) {
  const { isStaff, loading } = useAuth();
  if (loading) return <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-slate-500">Загрузка…</div>;
  if (!isStaff) return <Navigate to="/account" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="rooms/:id" element={<Room />} />
          <Route path="signin" element={<Auth />} />
          <Route path="add" element={<Protected><ListingForm /></Protected>} />
          <Route path="edit/:id" element={<Protected><ListingForm /></Protected>} />
          <Route path="account" element={<Protected><Account /></Protected>} />
          <Route path="account/chat" element={<Protected><Chat /></Protected>} />
          <Route path="account/chat/:id" element={<Protected><Chat /></Protected>} />
          <Route path="moderation" element={<StaffOnly><Moderation /></StaffOnly>} />
          <Route path="users" element={<Users />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}
