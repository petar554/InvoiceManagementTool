import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useOrganization } from "../contexts/OrganizationContext";
import { useNotification } from "../contexts/NotificationContext";
import apiService from "../services/apiService";
import {
  ArrowLeftIcon,
  PencilIcon,
  TrashIcon,
  DocumentTextIcon,
} from "@heroicons/react/24/outline";

const ClientDetailsPage = () => {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { currentOrganization } = useOrganization();
  const { showError, showSuccess } = useNotification();

  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState([]);
  const [stats, setStats] = useState({
    total_documents: 0,
    this_month: 0,
    by_type: {},
  });

  useEffect(() => {
    if (currentOrganization && clientId) {
      loadClientDetails();
      loadClientDocuments();
    }
  }, [currentOrganization, clientId]);

  const loadClientDetails = async () => {
    try {
      setLoading(true);
      console.log("📋 Loading client details for:", clientId);
      const data = await apiService.getClient(clientId);
      console.log("✅ Client data:", data);
      setClient(data.client || data);
    } catch (error) {
      console.error("❌ Error loading client:", error);
      showError("Failed to load client details");
      navigate("/clients");
    } finally {
      setLoading(false);
    }
  };

  const loadClientDocuments = async () => {
    try {
      // TODO: Implementirati getClientDocuments endpoint
      // const docs = await apiService.getClientDocuments(clientId);
      // setDocuments(docs);

      // Placeholder za sada
      setDocuments([]);
      setStats({
        total_documents: 0,
        this_month: 0,
        by_type: {
          faktura: 0,
          izvod: 0,
          ugovor: 0,
        },
      });
    } catch (error) {
      console.error("Error loading documents:", error);
    }
  };

  const handleEdit = () => {
    // TODO: Otvoriti edit modal ili navigirati na edit stranicu
    console.log("Edit client:", clientId);
  };

  const handleDelete = () => {
    // TODO: Otvoriti delete confirmation modal
    console.log("Delete client:", clientId);
  };

  const handleBack = () => {
    navigate("/clients");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Client not found</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeftIcon className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{client.name}</h1>
            <p className="text-gray-600 mt-1">PIB: {client.tax_id}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleEdit}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <PencilIcon className="w-4 h-4" />
            Edit
          </button>
          <button
            onClick={handleDelete}
            className="flex items-center gap-2 px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors"
          >
            <TrashIcon className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Documents</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">
                {stats.total_documents}
              </p>
            </div>
            <DocumentTextIcon className="w-12 h-12 text-blue-500" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">This Month</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">
                {stats.this_month}
              </p>
            </div>
            <DocumentTextIcon className="w-12 h-12 text-green-500" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Pending Review</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">0</p>
            </div>
            <DocumentTextIcon className="w-12 h-12 text-yellow-500" />
          </div>
        </div>
      </div>

      {/* Client Information */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Client Information
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-gray-600">Name</p>
            <p className="text-base text-gray-900 mt-1">{client.name}</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">PIB</p>
            <p className="text-base text-gray-900 mt-1">{client.tax_id}</p>
          </div>
          {client.email && (
            <div>
              <p className="text-sm text-gray-600">Email</p>
              <p className="text-base text-gray-900 mt-1">{client.email}</p>
            </div>
          )}
          {client.phone && (
            <div>
              <p className="text-sm text-gray-600">Phone</p>
              <p className="text-base text-gray-900 mt-1">{client.phone}</p>
            </div>
          )}
          {client.address && (
            <div>
              <p className="text-sm text-gray-600">Address</p>
              <p className="text-base text-gray-900 mt-1">{client.address}</p>
            </div>
          )}
          {client.city && (
            <div>
              <p className="text-sm text-gray-600">City</p>
              <p className="text-base text-gray-900 mt-1">{client.city}</p>
            </div>
          )}
          {client.industry && (
            <div>
              <p className="text-sm text-gray-600">Industry</p>
              <p className="text-base text-gray-900 mt-1">{client.industry}</p>
            </div>
          )}
        </div>
      </div>

      {/* Documents Section - Placeholder */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Recent Documents
        </h2>
        {documents.length === 0 ? (
          <div className="text-center py-12">
            <DocumentTextIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No documents yet</p>
          </div>
        ) : (
          <div className="space-y-2">{/* Document list will go here */}</div>
        )}
      </div>
    </div>
  );
};

export default ClientDetailsPage;
