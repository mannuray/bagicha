import { Route, Routes } from 'react-router';
import { AuditScreen } from '../screens/AuditScreen';
import { CatalogueScreen } from '../screens/plants/CatalogueScreen';
import { EntryScreen } from '../screens/plants/EntryScreen';
import { GrowingScreen } from '../screens/plants/GrowingScreen';
import { ReferenceScreen } from '../screens/plants/ReferenceScreen';
import { RegionScreen } from '../screens/plants/RegionScreen';
import { OperationsScreen } from '../screens/OperationsScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { UserDetailScreen } from '../screens/UserDetailScreen';
import { UsersScreen } from '../screens/UsersScreen';
import { Layout } from './Layout';
import { RequireAdmin } from './RequireAdmin';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route
        element={
          <RequireAdmin>
            <Layout />
          </RequireAdmin>
        }
      >
        <Route index element={<DashboardScreen />} />
        <Route path="users" element={<UsersScreen />} />
        <Route path="users/:userId" element={<UserDetailScreen />} />
        <Route path="operations" element={<OperationsScreen />} />
        <Route path="audit" element={<AuditScreen />} />
        <Route path="plants" element={<CatalogueScreen />} />
        <Route path="plants/growing" element={<GrowingScreen />} />
        <Route path="plants/reference" element={<ReferenceScreen />} />
        <Route path="plants/reference/regions/:region" element={<RegionScreen />} />
        <Route path="plants/:kind/:key" element={<EntryScreen />} />
      </Route>
    </Routes>
  );
}
