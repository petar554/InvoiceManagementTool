// API service for Invoice Management Tool
const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL;
  }

  /**
   * get auth headers with current user token
   */
  async getAuthHeaders() {
    try {
      // Get current session from Supabase
      const { auth } = await import("../lib/supabase");
      const { data } = await auth.getSession();

      if (!data?.session?.access_token) {
        throw new Error("No valid auth session");
      }

      return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`,
      };
    } catch (error) {
      console.error("Failed to get auth headers:", error);
      throw new Error("Authentication required");
    }
  }

  /**
   * authenticated API request with organization context
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const headers = await this.getAuthHeaders();

    // Add organization_id header if available
    const currentOrgId = localStorage.getItem("currentOrganizationId");
    if (currentOrgId) {
      headers["X-Organization-Id"] = currentOrgId;
    }

    const config = {
      headers,
      ...options,
      headers: {
        ...headers,
        ...(options.headers || {}),
      },
    };

    try {
      const response = await fetch(url, config);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.error || `HTTP error! status: ${response.status}`
        );
      }

      return await response.json();
    } catch (error) {
      console.error(`API request failed: ${endpoint}`, error);
      throw error;
    }
  }

  // =====================================
  // ORGANIZATIONS API
  // =====================================

  /**
   * get all organizations for current user
   */
  async getMyOrganizations() {
    return this.request("/organizations/my");
  }

  /**
   * get single organization by ID
   */
  async getOrganization(id) {
    return this.request(`/organizations/${id}`);
  }

  /**
   * create new organization
   */
  async createOrganization(data) {
    return this.request("/organizations", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  /**
   * update organization
   */
  async updateOrganization(id, updates) {
    return this.request(`/organizations/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  /**
   * delete organization
   */
  async deleteOrganization(id) {
    return this.request(`/organizations/${id}`, {
      method: "DELETE",
    });
  }

  /**
   * get organization members
   */
  async getOrganizationMembers(id) {
    return this.request(`/organizations/${id}/members`);
  }

  /**
   * add member to organization
   */
  async addOrganizationMember(organizationId, memberData) {
    return this.request(`/organizations/${organizationId}/members`, {
      method: "POST",
      body: JSON.stringify(memberData),
    });
  }

  /**
   * remove member from organization
   */
  async removeOrganizationMember(organizationId, userId) {
    return this.request(`/organizations/${organizationId}/members/${userId}`, {
      method: "DELETE",
    });
  }

  /**
   * get organization statistics
   */
  async getOrganizationStats(id) {
    return this.request(`/organizations/${id}/stats`);
  }

  // =====================================
  // CLIENTS API
  // =====================================

  /**
   * get all clients for current organization
   */
  async getClients(organizationId) {
    const query = organizationId ? `?organization_id=${organizationId}` : "";
    return this.request(`/clients${query}`);
  }

  /**
   * get single client by ID
   */
  async getClient(id) {
    return this.request(`/clients/${id}`);
  }

  /**
   * create new client
   */
  async createClient(data) {
    return this.request("/clients", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  /**
   * update client
   */
  async updateClient(id, updates) {
    return this.request(`/clients/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  /**
   * delete client
   */
  async deleteClient(id) {
    return this.request(`/clients/${id}`, {
      method: "DELETE",
    });
  }

  /**
   * search clients by PIB or name
   */
  async searchClients(query, organizationId) {
    return this.request("/clients/search", {
      method: "POST",
      body: JSON.stringify({
        query,
        organization_id: organizationId,
      }),
    });
  }

  /**
   * get client documents
   */
  async getClientDocuments(clientId) {
    return this.request(`/clients/${clientId}/documents`);
  }

  // =====================================
  // DOCUMENTS API
  // =====================================

  /**
   * get all documents with filtering and pagination
   */
  async getDocuments(params = {}) {
    const searchParams = new URLSearchParams();

    if (params.page) searchParams.append("page", params.page);
    if (params.limit) searchParams.append("limit", params.limit);
    if (params.search) searchParams.append("search", params.search);
    if (params.type) searchParams.append("type", params.type);
    if (params.status) searchParams.append("status", params.status);
    if (params.dateFrom) searchParams.append("dateFrom", params.dateFrom);
    if (params.dateTo) searchParams.append("dateTo", params.dateTo);
    if (params.sortField) searchParams.append("sortField", params.sortField);
    if (params.sortOrder) searchParams.append("sortOrder", params.sortOrder);

    const query = searchParams.toString();
    const endpoint = `/documents${query ? `?${query}` : ""}`;

    return this.request(endpoint);
  }

  /**
   * get single document by ID
   */
  async getDocument(id) {
    return this.request(`/documents/${id}`);
  }

  /**
   * upload new document(s)
   */
  async uploadDocuments(files, metadata = {}) {
    const formData = new FormData();

    // add files to form data
    if (Array.isArray(files)) {
      files.forEach((file, index) => {
        formData.append("documents", file);
      });
    } else {
      formData.append("documents", files);
    }

    // add metadata
    if (metadata.description) {
      formData.append("description", metadata.description);
    }

    //for file uploads, we need to:
    // 1. get auth token
    // 2. let the browser set the correct multipart/form-data boundary
    const url = `${this.baseURL}/documents/upload`;

    // get auth headers but only use Authorization (no Content-Type for multipart)
    const authHeaders = await this.getAuthHeaders();
    const currentOrgId = localStorage.getItem("currentOrganizationId");
    const headers = {
      Authorization: authHeaders.Authorization,
      ...(currentOrgId ? { "X-Organization-Id": currentOrgId } : {}),
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.error || `HTTP error! status: ${response.status}`
        );
      }

      return await response.json();
    } catch (error) {
      console.error("Upload failed:", error);
      throw error;
    }
  }

  /**
   * update document
   */
  async updateDocument(id, updates) {
    return this.request(`/documents/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }

  /**
   * delete document
   */
  async deleteDocument(id) {
    return this.request(`/documents/${id}`, {
      method: "DELETE",
    });
  }

  /**
   * search documents with advanced filtering
   */
  async searchDocuments(query, filters = {}) {
    return this.request("/documents/search", {
      method: "POST",
      body: JSON.stringify({
        query,
        ...filters,
      }),
    });
  }

  /**
   * get document statistics for dashboard
   */
  async getDocumentStatistics() {
    return this.request("/documents/statistics");
  }

  // =====================================
  // EMAIL API
  // =====================================

  /**
   * configure email settings
   */
  async configureEmail(config) {
    return this.request("/email/configure", {
      method: "POST",
      body: JSON.stringify(config),
    });
  }

  /**
   * test email connection
   */
  async testEmailConnection() {
    return this.request("/email/test", {
      method: "POST",
    });
  }

  /**
   * process emails for new documents
   */
  async processEmails() {
    return this.request("/email/process", {
      method: "POST",
    });
  }

  /**
   * get email processing status
   */
  async getEmailStatus() {
    return this.request("/email/status");
  }

  /**
   * disconnect email service
   */
  async disconnectEmail() {
    return this.request("/email/disconnect", {
      method: "DELETE",
    });
  }

  // =====================================
  // AUTH API (Optional - Supabase handles most)
  // =====================================

  /**
   *get current user profile
   */
  async getUserProfile() {
    return this.request("/auth/profile");
  }

  /**
   * update user profile
   */
  async updateUserProfile(updates) {
    return this.request("/auth/profile", {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  }
}

// singleton instance
const apiService = new ApiService();

export default apiService;

export const {
  // organizations
  getMyOrganizations,
  getOrganization,
  createOrganization,
  updateOrganization,
  deleteOrganization,
  getOrganizationMembers,
  addOrganizationMember,
  removeOrganizationMember,
  getOrganizationStats,
  // clients
  getClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
  searchClients,
  getClientDocuments,
  // documents
  getDocuments,
  getDocument,
  uploadDocuments,
  updateDocument,
  deleteDocument,
  searchDocuments,
  getDocumentStatistics,
  // email
  configureEmail,
  testEmailConnection,
  processEmails,
  getEmailStatus,
  disconnectEmail,
  // auth
  getUserProfile,
  updateUserProfile,
} = apiService;
