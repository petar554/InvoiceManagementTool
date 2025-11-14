import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useOrganization } from "../contexts/OrganizationContext";
import { useNotification } from "../contexts/NotificationContext";
import apiService from "../services/apiService";
import {
  UsersIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";

const ClientsPage = () => {
  const navigate = useNavigate();
  const { currentOrganization, isAccountant } = useOrganization();
  const { showError, showSuccess } = useNotification();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (currentOrganization) {
      loadClients();
    }
  }, [currentOrganization]);

  const loadClients = async () => {
    try {
      setLoading(true);
      console.log("Loading clients for organization:", currentOrganization.id);
      const data = await apiService.getClients(currentOrganization.id);
      console.log("API Response:", data);
      console.log("Clients array:", data.clients);
      setClients(data.clients || []);
    } catch (error) {
      console.error("Error loading clients:", error);
      showError("Failed to load clients");
    } finally {
      setLoading(false);
    }
  };

  const handleAddClient = () => {
    setEditingClient(null);
    setShowClientModal(true);
  };

  const handleEditClient = (client) => {
    setEditingClient(client);
    setShowClientModal(true);
  };

  const handleSaveClient = async (formData) => {
    setSaving(true);
    try {
      // PIB validacija: 8 cifara
      if (!/^[0-9]{8}$/.test(formData.tax_id)) {
        showError("PIB mora imati tačno 8 cifara.");
        setSaving(false);
        return;
      }
      // Unique PIB u organizaciji
      const exists = clients.some(
        (c) =>
          c.tax_id === formData.tax_id &&
          (!editingClient || c.id !== editingClient.id)
      );
      if (exists) {
        showError("Klijent sa ovim PIB-om već postoji.");
        setSaving(false);
        return;
      }
      if (editingClient) {
        await apiService.updateClient(editingClient.id, formData);
        showSuccess("Klijent je uspješno ažuriran.");
      } else {
        await apiService.createClient({
          ...formData,
          organization_id: currentOrganization.id,
        });
        showSuccess("Klijent je uspješno kreiran.");
      }
      setShowClientModal(false);
      setEditingClient(null);
      await loadClients();
    } catch (error) {
      showError(error.message || "Greška pri snimanju klijenta.");
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetails = (clientId) => {
    navigate(`/clients/${clientId}`);
  };

  const filteredClients = clients.filter(
    (client) =>
      client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.tax_id?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!currentOrganization) {
    return (
      <div className="text-center py-12">
        <UsersIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Organization Selected
        </h3>
        <p className="text-gray-500">
          Please select an organization from the sidebar.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clients</h1>
          <p className="text-gray-600 mt-1">
            Manage your organization's clients
          </p>
        </div>

        <button
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          onClick={handleAddClient}
        >
          <PlusIcon className="w-5 h-5" />
          Add Client
        </button>

        {/* {isAccountant && (
          <button
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            onClick={handleAddClient}
          >
            <PlusIcon className="w-5 h-5" />
            Add Client
          </button>
        )} */}
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="relative">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search clients by name or PIB..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Clients List */}
      {loading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="text-gray-500 mt-4">Loading clients...</p>
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg border border-gray-200">
          <UsersIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {searchQuery ? "No clients found" : "No clients yet"}
          </h3>
          <p className="text-gray-500">
            {searchQuery
              ? "Try adjusting your search criteria"
              : "Get started by adding your first client"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClients.map((client) => (
            <div
              key={client.id}
              className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-semibold text-gray-900 truncate">
                    {client.name}
                  </h3>
                  {client.tax_id && (
                    <p className="text-sm text-gray-600">
                      PIB: {client.tax_id}
                    </p>
                  )}
                </div>
                <button
                  className="text-xs text-blue-600 hover:underline ml-2"
                  onClick={() => handleEditClient(client)}
                >
                  Edit
                </button>
              </div>

              {client.email && (
                <p className="text-sm text-gray-600 mb-2">{client.email}</p>
              )}

              {client.phone && (
                <p className="text-sm text-gray-600 mb-2">{client.phone}</p>
              )}

              <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200">
                <span className="text-xs text-gray-500">
                  {client.document_count || 0} documents
                </span>
                <button
                  onClick={() => handleViewDetails(client.id)}
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                >
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Client Modal */}
      {showClientModal && (
        <ClientModal
          client={editingClient}
          onClose={() => {
            setShowClientModal(false);
            setEditingClient(null);
          }}
          onSave={handleSaveClient}
          saving={saving}
        />
      )}
    </div>
  );
};

// Modal za dodavanje/izmjenu klijenta
const ClientModal = ({ client, onClose, onSave, saving }) => {
  const [formData, setFormData] = useState({
    name: client?.name || "",
    tax_id: client?.tax_id || "",
    email: client?.email || "",
    phone: client?.phone || "",
    address: client?.address || "",
    city: client?.city || "",
    account_numbers: client?.account_numbers || [],
    email_domains: client?.email_domains || [], // Actually stores alternative emails
  });

  const [accountNumberInput, setAccountNumberInput] = useState("");
  const [alternativeEmailInput, setAlternativeEmailInput] = useState("");

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleAddAccountNumber = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const value = accountNumberInput.trim();
      if (value && !formData.account_numbers.includes(value)) {
        setFormData({
          ...formData,
          account_numbers: [...formData.account_numbers, value],
        });
        setAccountNumberInput("");
      }
    }
  };

  const handleAddAlternativeEmail = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const value = alternativeEmailInput.trim();
      // Simple email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (
        value &&
        emailRegex.test(value) &&
        !formData.email_domains.includes(value)
      ) {
        setFormData({
          ...formData,
          email_domains: [...formData.email_domains, value],
        });
        setAlternativeEmailInput("");
      } else if (value && !emailRegex.test(value)) {
        // Could show error, but for now just ignore invalid emails
        setAlternativeEmailInput("");
      }
    }
  };

  const removeAccountNumber = (indexToRemove) => {
    setFormData({
      ...formData,
      account_numbers: formData.account_numbers.filter(
        (_, index) => index !== indexToRemove
      ),
    });
  };

  const removeAlternativeEmail = (indexToRemove) => {
    setFormData({
      ...formData,
      email_domains: formData.email_domains.filter(
        (_, index) => index !== indexToRemove
      ),
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-gray-200 flex-shrink-0">
          <h3 className="text-lg font-semibold text-gray-900">
            {client ? "Edit Client" : "Add Client"}
          </h3>
        </div>
        <div className="overflow-y-auto flex-1 p-6">
          <form onSubmit={handleSubmit} className="space-y-4" id="client-form">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name *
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
                PIB *
              </label>
              <input
                type="text"
                name="tax_id"
                value={formData.tax_id}
                onChange={handleChange}
                required
                maxLength={8}
                pattern="[0-9]{8}"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Phone
              </label>
              <input
                type="text"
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
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                City
              </label>
              <input
                type="text"
                name="city"
                value={formData.city}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Account Numbers
              </label>
              <div className="space-y-2">
                {/* Tags display */}
                {formData.account_numbers.length > 0 && (
                  <div className="flex flex-wrap gap-2 p-2 bg-gray-50 rounded-lg border border-gray-200">
                    {formData.account_numbers.map((number, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full"
                      >
                        {number}
                        <button
                          type="button"
                          onClick={() => removeAccountNumber(index)}
                          className="ml-1 text-blue-600 hover:text-blue-800 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {/* Input field */}
                <input
                  type="text"
                  value={accountNumberInput}
                  onChange={(e) => setAccountNumberInput(e.target.value)}
                  onKeyDown={handleAddAccountNumber}
                  placeholder="540-000000000787106 (press Enter)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Press Enter after each account number for IZVOD auto-assignment
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Alternative Email Addresses
              </label>
              <div className="space-y-2">
                {/* Tags display */}
                {formData.email_domains.length > 0 && (
                  <div className="flex flex-wrap gap-2 p-2 bg-gray-50 rounded-lg border border-gray-200">
                    {formData.email_domains.map((email, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-800 text-sm rounded-full"
                      >
                        {email}
                        <button
                          type="button"
                          onClick={() => removeAlternativeEmail(index)}
                          className="ml-1 text-green-600 hover:text-green-800 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {/* Input field */}
                <input
                  type="email"
                  value={alternativeEmailInput}
                  onChange={(e) => setAlternativeEmailInput(e.target.value)}
                  onKeyDown={handleAddAlternativeEmail}
                  placeholder="alternative@company.me (press Enter)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Press Enter after each email for fallback identification
              </p>
            </div>
          </form>
        </div>
        <div className="flex gap-3 p-6 border-t border-gray-200 flex-shrink-0 bg-gray-50">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="client-form"
            disabled={saving}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ClientsPage;
