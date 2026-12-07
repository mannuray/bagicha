import { Route, Routes } from 'react-router';
import { DashboardScreen } from '../screens/DashboardScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { RequireAdmin } from './RequireAdmin';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route
        path="/"
        element={
          <RequireAdmin>
            <DashboardScreen />
          </RequireAdmin>
        }
      />
    </Routes>
  );
}
