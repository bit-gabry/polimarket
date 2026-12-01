import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Web3Provider } from './contexts/Web3Context';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { USER_ROLES } from './config/constants';

// Pages
import { MarketsPage } from './pages/MarketsPage';
import { MarketDetailPage } from './pages/MarketDetailPage';
import { CreateMarketPage } from './pages/CreateMarketPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Web3Provider>
          <AuthProvider>
            <SocketProvider>
              <Routes>
                <Route element={<AppLayout />}>
                  {/* Public routes */}
                  <Route path="/" element={<MarketsPage />} />
                  <Route path="/markets" element={<MarketsPage />} />
                  <Route path="/markets/:id" element={<MarketDetailPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/unauthorized" element={<UnauthorizedPage />} />

                  {/* Protected Student Representative Route */}
                  <Route
                    path="/create"
                    element={
                      <ProtectedRoute allowedRoles={[USER_ROLES.REPRESENTATIVE]}>
                        <CreateMarketPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected User Profile Route */}
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />

                  {/* 404 Catch-All */}
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </SocketProvider>
          </AuthProvider>
        </Web3Provider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
