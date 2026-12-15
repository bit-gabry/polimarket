import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Web3Provider } from './contexts/Web3Context';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ToastProvider } from './contexts/ToastContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { ProtectedRoute, GuestRoute } from './components/layout/ProtectedRoute';
import { USER_ROLES } from './config/constants';

import { MarketsPage } from './pages/MarketsPage';
import { MarketDetailPage } from './pages/MarketDetailPage';
import { CreateMarketPage } from './pages/CreateMarketPage';
import { OraclePage } from './pages/OraclePage';
import { RepresentativesPage } from './pages/RepresentativesPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <Web3Provider>
            <AuthProvider>
              <SocketProvider>
                <Routes>
                  <Route element={<AuthLayout />}>
                    <Route
                      path="/login"
                      element={
                        <GuestRoute>
                          <LoginPage />
                        </GuestRoute>
                      }
                    />
                    <Route
                      path="/register"
                      element={<RegisterPage />}
                    />
                  </Route>

                  <Route
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/" element={<MarketsPage />} />
                    <Route path="/markets" element={<MarketsPage />} />
                    <Route path="/markets/:id" element={<MarketDetailPage />} />
                    <Route path="/unauthorized" element={<UnauthorizedPage />} />

                    <Route
                      path="/create"
                      element={
                        <ProtectedRoute allowedRoles={[USER_ROLES.REPRESENTATIVE]}>
                          <CreateMarketPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/oracle"
                      element={
                        <ProtectedRoute allowedRoles={[USER_ROLES.ORACLE_ADMIN]}>
                          <OraclePage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/oracle/representatives"
                      element={
                        <ProtectedRoute allowedRoles={[USER_ROLES.ORACLE_ADMIN]}>
                          <RepresentativesPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute>
                          <ProfilePage />
                        </ProtectedRoute>
                      }
                    />

                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </SocketProvider>
            </AuthProvider>
          </Web3Provider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
