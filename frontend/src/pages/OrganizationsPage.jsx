import { useState, useEffect } from "react";
import { useOrganization } from "../contexts/OrganizationContext";
import { useNotification } from "../contexts/NotificationContext";
import apiService from "../services/apiService";
import {
  BuildingOfficeIcon,
  UsersIcon,
  DocumentTextIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";

const OrganizationsPage = () => {
  const {
    currentOrganization,
    organizations,
    isOrgAdmin,
    refreshOrganizations,
  } = useOrganization();
  const { showNotification } = useNotification();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingOrg, setEditingOrg] = useState(null);

  console.log("OrganizationsPage Debug:", {
    currentOrganization,
    organizations,
    isOrgAdmin,
    userRole: currentOrganization?.user_role,
  });

  useEffect(() => {
    if (currentOrganization) {
      loadStats();
    }
  }, [currentOrganization]);

  const loadStats = async () => {
    try {
      setLoading(true);
      const data = await apiService.getOrganizationStats(
        currentOrganization.id
      );
      setStats(data);
    } catch (error) {
      console.error("Error loading stats:", error);
      showNotification("error", "Failed to load organization statistics");
    } finally {
      setLoading(false);
    }
  };

  const handleEditOrganization = (org) => {
    setEditingOrg(org);
    setShowEditModal(true);
  };

  const handleSaveOrganization = async (formData) => {
    try {
      if (editingOrg) {
        await apiService.updateOrganization(editingOrg.id, formData);
        showNotification("success", "Organization updated successfully");
      } else {
        await apiService.createOrganization(formData);
        showNotification("success", "Organization created successfully");
      }

      await refreshOrganizations();
      setShowEditModal(false);
      setEditingOrg(null);
    } catch (error) {
      console.error("Error saving organization:", error);
      showNotification("error", error.message || "Failed to save organization");
    }
  };

  const getSubscriptionBadge = (tier) => {
    const badges = {
      trial: { text: "Trial", color: "bg-yellow-100 text-yellow-800" },
      starter: { text: "Starter", color: "bg-blue-100 text-blue-800" },
      professional: { text: "Pro", color: "bg-purple-100 text-purple-800" },
      business: { text: "Business", color: "bg-green-100 text-green-800" },
      enterprise: { text: "Enterprise", color: "bg-gray-900 text-white" },
    };
    return badges[tier] || badges.starter;
  };

  if (!isOrgAdmin) {
    return (
      <div className="text-center py-12">
        <BuildingOfficeIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          Access Denied
        </h3>
        <p className="text-gray-500">
          Only organization administrators can access this page.
        </p>
      </div>
    );
  }

  if (!currentOrganization) {
    return (
      <div className="text-center py-12">
        <BuildingOfficeIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Organization Selected
        </h3>
        <p className="text-gray-500">
          Please select an organization from the sidebar.
        </p>
      </div>
    );
  }

  const badge = getSubscriptionBadge(currentOrganization.subscription_tier);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Organization Settings
          </h1>
          <p className="text-gray-600 mt-1">
            Manage your organization details and view statistics
          </p>
        </div>
      </div>

      {/* Organization Info Card */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-blue-100 rounded-lg flex items-center justify-center">
              <BuildingOfficeIcon className="w-8 h-8 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                {currentOrganization.name}
              </h2>
              <p className="text-gray-600">{currentOrganization.email}</p>
              <div className="flex items-center gap-2 mt-2">
                <span
                  className={`px-3 py-1 text-sm font-medium rounded-full ${badge.color}`}
                >
                  {badge.text}
                </span>
                <span
                  className={`px-3 py-1 text-sm font-medium rounded-full ${
                    currentOrganization.is_active
                      ? "bg-green-100 text-green-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  {currentOrganization.is_active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => handleEditOrganization(currentOrganization)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <PencilIcon className="w-4 h-4" />
            Edit
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-gray-200">
          <div>
            <label className="text-sm text-gray-500">Tax ID (PIB)</label>
            <p className="text-lg font-semibold text-gray-900">
              {currentOrganization.tax_id || "N/A"}
            </p>
          </div>
          <div>
            <label className="text-sm text-gray-500">Created</label>
            <p className="text-lg font-semibold text-gray-900">
              {new Date(currentOrganization.created_at).toLocaleDateString()}
            </p>
          </div>
          <div>
            <label className="text-sm text-gray-500">Trial Ends</label>
            <p className="text-lg font-semibold text-gray-900">
              {currentOrganization.trial_ends_at
                ? new Date(
                    currentOrganization.trial_ends_at
                  ).toLocaleDateString()
                : "N/A"}
            </p>
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatCard
            title="Total Clients"
            value={stats.total_clients || 0}
            max={stats.max_clients}
            icon={UsersIcon}
            color="blue"
          />
          <StatCard
            title="Documents This Month"
            value={stats.documents_this_month || 0}
            max={stats.max_documents_per_month}
            icon={DocumentTextIcon}
            color="green"
          />
          <StatCard
            title="Total Members"
            value={stats.total_members || 0}
            max={stats.max_users}
            icon={UsersIcon}
            color="purple"
          />
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <EditOrganizationModal
          organization={editingOrg}
          onClose={() => {
            setShowEditModal(false);
            setEditingOrg(null);
          }}
          onSave={handleSaveOrganization}
        />
      )}
    </div>
  );
};

// Stat Card Component
const StatCard = ({ title, value, max, icon: Icon, color }) => {
  const percentage = max ? Math.round((value / max) * 100) : 0;
  const isNearLimit = percentage > 80;

  const colorClasses = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-green-100 text-green-600",
    purple: "bg-purple-100 text-purple-600",
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div
          className={`w-12 h-12 rounded-lg flex items-center justify-center ${colorClasses[color]}`}
        >
          <Icon className="w-6 h-6" />
        </div>
        {max && (
          <span
            className={`text-sm font-medium ${
              isNearLimit ? "text-red-600" : "text-gray-500"
            }`}
          >
            {value} / {max}
          </span>
        )}
      </div>
      <h3 className="text-sm text-gray-500 mb-1">{title}</h3>
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      {max && (
        <div className="mt-4">
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${
                isNearLimit ? "bg-red-500" : `bg-${color}-500`
              }`}
              style={{ width: `${Math.min(percentage, 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

// Edit Organization Modal
const EditOrganizationModal = ({ organization, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    name: organization?.name || "",
    email: organization?.email || "",
    tax_id: organization?.tax_id || "",
    phone: organization?.phone || "",
    address: organization?.address || "",
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(formData);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            {organization ? "Edit Organization" : "Create Organization"}
          </h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Organization Name *
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email *
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tax ID (PIB)
            </label>
            <input
              type="text"
              name="tax_id"
              value={formData.tax_id}
              onChange={handleChange}
              maxLength="50"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Phone
            </label>
            <input
              type="tel"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Address
            </label>
            <textarea
              name="address"
              value={formData.address}
              onChange={handleChange}
              rows="2"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OrganizationsPage;
