import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { OrganizationProvider } from "./contexts/OrganizationContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import ProtectedRoute, { PublicRoute } from "./components/ProtectedRoute";
import Layout from "./components/Layout";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import DocumentsPage from "./pages/DocumentsPage";
import UploadPage from "./pages/UploadPage";
import ProfilePage from "./pages/ProfilePage";
import ClientsPage from "./pages/ClientsPage";
import ClientDetailsPage from "./pages/ClientDetailsPage";
import OrganizationsPage from "./pages/OrganizationsPage";

function App() {
  return (
    <AuthProvider>
      <OrganizationProvider>
        <NotificationProvider>
          <div className="min-h-screen bg-gray-50">
            <Routes>
              {/* public routes */}
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <LoginPage />
                  </PublicRoute>
                }
              />
              <Route
                path="/register"
                element={
                  <PublicRoute>
                    <RegisterPage />
                  </PublicRoute>
                }
              />

              {/* protected routes with layout */}
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Routes>
                        <Route
                          path="/"
                          element={<Navigate to="/dashboard" replace />}
                        />
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/clients" element={<ClientsPage />} />
                        <Route
                          path="/clients/:clientId"
                          element={<ClientDetailsPage />}
                        />
                        <Route path="/documents" element={<DocumentsPage />} />
                        <Route path="/upload" element={<UploadPage />} />
                        <Route
                          path="/organizations"
                          element={<OrganizationsPage />}
                        />
                        <Route path="/profile" element={<ProfilePage />} />

                        {/* fallback route */}
                        <Route
                          path="*"
                          element={<Navigate to="/dashboard" replace />}
                        />
                      </Routes>
                    </Layout>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </div>
        </NotificationProvider>
      </OrganizationProvider>
    </AuthProvider>
  );
}

export default App;
