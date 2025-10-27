import { createContext, useContext, useState, useEffect } from "react";
import { supabase } from "../lib/supabase";

const OrganizationContext = createContext();

export const useOrganization = () => {
  const context = useContext(OrganizationContext);
  if (!context) {
    throw new Error("useOrganization must be used within OrganizationProvider");
  }
  return context;
};

export const OrganizationProvider = ({ children }) => {
  const [currentOrganization, setCurrentOrganization] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);

  useEffect(() => {
    loadOrganizations();
  }, []);

  //load saved organization from localStorage
  useEffect(() => {
    if (organizations.length > 0 && !currentOrganization) {
      const savedOrgId = localStorage.getItem("currentOrganizationId");
      if (savedOrgId) {
        const savedOrg = organizations.find((org) => org.id === savedOrgId);
        if (savedOrg) {
          setCurrentOrganization(savedOrg);
          setUserRole(savedOrg.user_role);
          localStorage.setItem("currentOrganizationId", savedOrg.id);
        } else {
          // fallback to first organization
          setCurrentOrganization(organizations[0]);
          setUserRole(organizations[0].user_role);
          localStorage.setItem("currentOrganizationId", organizations[0].id);
        }
      } else {
        // set first organization as default
        setCurrentOrganization(organizations[0]);
        setUserRole(organizations[0].user_role);
        localStorage.setItem("currentOrganizationId", organizations[0].id);
      }
    }
  }, [organizations]);

  const loadOrganizations = async () => {
    try {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setOrganizations([]);
        setCurrentOrganization(null);
        return;
      }

      // fetch organizations where user is a member
      console.log("Loading organizations for user:", user.id);
      const { data, error } = await supabase
        .from("organization_members")
        .select(
          `
          role,
          organizations (
            id,
            name,
            email,
            tax_id,
            subscription_tier,
            trial_ends_at,
            is_active,
            created_at
          )
        `
        )
        .eq("user_id", user.id);

      console.log("Organization query result:", { data, error });

      if (error) throw error;

      const orgsWithRole = data.map((item) => ({
        ...item.organizations,
        user_role: item.role,
      }));

      console.log("Mapped organizations:", orgsWithRole);
      setOrganizations(orgsWithRole);
    } catch (error) {
      console.error("Error loading organizations:", error);
      setOrganizations([]);
    } finally {
      setLoading(false);
    }
  };

  const switchOrganization = (organizationId) => {
    const org = organizations.find((o) => o.id === organizationId);
    if (org) {
      setCurrentOrganization(org);
      setUserRole(org.user_role);
      localStorage.setItem("currentOrganizationId", organizationId);
    }
  };

  const refreshOrganizations = async () => {
    await loadOrganizations();
  };

  const value = {
    currentOrganization,
    organizations,
    loading,
    userRole,
    switchOrganization,
    refreshOrganizations,
    // helper functions
    isOrgAdmin: userRole === "org_admin",
    isAccountant: userRole === "accountant" || userRole === "org_admin",
    isClient: userRole === "client",
  };

  return (
    <OrganizationContext.Provider value={value}>
      {children}
    </OrganizationContext.Provider>
  );
};
