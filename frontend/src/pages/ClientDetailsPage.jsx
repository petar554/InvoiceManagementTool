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
  FolderIcon,
  FolderOpenIcon,
  ChevronRightIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";

// Inicijalna folder struktura
const INITIAL_FOLDER_STRUCTURE = [
  {
    id: "fakture",
    name: "Fakture",
    type: "folder",
    expanded: false,
    documentCount: 0,
    children: [
      {
        id: "ulazne-fakture",
        name: "Ulazne fakture",
        type: "folder",
        expanded: false,
        documentCount: 0,
        children: [],
      },
      {
        id: "izlazne-fakture",
        name: "Izlazne fakture",
        type: "folder",
        expanded: false,
        documentCount: 0,
        children: [],
      },
    ],
  },
  {
    id: "izvodi",
    name: "Izvodi",
    type: "folder",
    expanded: false,
    documentCount: 0,
    children: [],
  },
  {
    id: "ugovori",
    name: "Ugovori",
    type: "folder",
    expanded: false,
    documentCount: 0,
    children: [],
  },
];

const ClientDetailsPage = () => {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { currentOrganization } = useOrganization();
  const { showError, showSuccess } = useNotification();

  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState([]);
  const [folderStructure, setFolderStructure] = useState(
    INITIAL_FOLDER_STRUCTURE
  );
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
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

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiService.deleteClient(clientId);
      showSuccess("Klijent je uspješno obrisan");
      navigate("/clients");
    } catch (error) {
      console.error("Error deleting client:", error);
      showError(error.message || "Greška pri brisanju klijenta");
    } finally {
      setDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const handleBack = () => {
    navigate("/clients");
  };

  //toggle folder expand/collapse
  const toggleFolder = (folderId) => {
    const updateFolders = (folders) => {
      return folders.map((folder) => {
        if (folder.id === folderId) {
          return { ...folder, expanded: !folder.expanded };
        }
        if (folder.children && folder.children.length > 0) {
          return { ...folder, children: updateFolders(folder.children) };
        }
        return folder;
      });
    };
    setFolderStructure(updateFolders(folderStructure));
  };

  // Select folder to show its documents
  const handleFolderClick = (folder) => {
    setSelectedFolder(folder);
    console.log("📁 Selected folder:", folder.name);
    // TODO: Load documents for this folder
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
            onClick={() => setShowDeleteModal(true)}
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

      {/* Documents Section with Folder Structure */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Folder Tree - Left Sidebar */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              Document Folders
            </h2>
            <FolderTree
              folders={folderStructure}
              onToggle={toggleFolder}
              onSelect={handleFolderClick}
              selectedFolder={selectedFolder}
            />
          </div>
        </div>

        {/* Documents List - Main Content */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              {selectedFolder ? `${selectedFolder.name}` : "All Documents"}
            </h2>
            {documents.length === 0 ? (
              <div className="text-center py-12">
                <DocumentTextIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">
                  {selectedFolder
                    ? `No documents in ${selectedFolder.name}`
                    : "No documents yet"}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Document list will go here */}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        clientName={client?.name}
        isDeleting={deleting}
      />
    </div>
  );
};

// FolderTree Component - rekurzivna komponenta za prikaz folder strukture
const FolderTree = ({
  folders,
  onToggle,
  onSelect,
  selectedFolder,
  level = 0,
}) => {
  return (
    <div className="space-y-1">
      {folders.map((folder) => (
        <FolderItem
          key={folder.id}
          folder={folder}
          onToggle={onToggle}
          onSelect={onSelect}
          selectedFolder={selectedFolder}
          level={level}
        />
      ))}
    </div>
  );
};

// FolderItem Component - pojedinačni folder
const FolderItem = ({ folder, onToggle, onSelect, selectedFolder, level }) => {
  const isSelected = selectedFolder?.id === folder.id;
  const hasChildren = folder.children && folder.children.length > 0;
  const indentClass = `pl-${level * 4}`;

  return (
    <div>
      <div
        className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors ${
          isSelected
            ? "bg-blue-50 text-blue-700"
            : "hover:bg-gray-100 text-gray-700"
        }`}
        style={{ paddingLeft: `${level * 16}px` }}
      >
        {/* Toggle button for folders with children */}
        {hasChildren && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggle(folder.id);
            }}
            className="p-1 hover:bg-gray-200 rounded"
          >
            {folder.expanded ? (
              <ChevronDownIcon className="w-4 h-4" />
            ) : (
              <ChevronRightIcon className="w-4 h-4" />
            )}
          </button>
        )}

        {/* Folder icon and name */}
        <div
          className="flex items-center gap-2 flex-1"
          onClick={() => onSelect(folder)}
        >
          {folder.expanded && hasChildren ? (
            <FolderOpenIcon className="w-5 h-5" />
          ) : (
            <FolderIcon className="w-5 h-5" />
          )}
          <span className="text-sm font-medium">{folder.name}</span>
          {folder.documentCount > 0 && (
            <span className="text-xs text-gray-500 ml-auto">
              ({folder.documentCount})
            </span>
          )}
        </div>
      </div>

      {/* Render children if expanded */}
      {hasChildren && folder.expanded && (
        <FolderTree
          folders={folder.children}
          onToggle={onToggle}
          onSelect={onSelect}
          selectedFolder={selectedFolder}
          level={level + 1}
        />
      )}
    </div>
  );
};

// Delete Confirmation Modal Component
const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  clientName,
  isDeleting,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
            <TrashIcon className="w-6 h-6 text-red-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">
            Obriši klijenta
          </h3>
        </div>

        <p className="text-gray-600 mb-6">
          Da li ste sigurni da želite obrisati klijenta{" "}
          <strong>{clientName}</strong>? Ova akcija se ne može poništiti.
        </p>

        <div className="flex gap-3 justify-end">
          <button
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Odustani
          </button>
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isDeleting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Brisanje...
              </>
            ) : (
              "Obriši"
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ClientDetailsPage;
