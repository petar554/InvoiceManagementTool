/**
 * Authorization Middleware
 * Handles organization membership checks and role-based access control
 */

const { supabaseAdmin } = require("../config/supabase");

/**
 * Middleware to check if user is a member of the specified organization
 * Extracts organization_id from params, query, or body
 * Attaches userRole and organizationId to request
 */
const checkOrgMembership = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // #TODO: delete in prod
    // Debug: log headers to verify
    console.log("Headers received:", {
      "x-organization-id": req.headers["x-organization-id"],
      authorization: req.headers.authorization ? "Present" : "Missing",
    });

    let organizationId =
      req.params.organizationId ||
      req.query.organization_id ||
      req.body.organization_id ||
      req.headers["x-organization-id"]; // Express converts headers to lowercase

    console.log("📋 Organization ID extracted:", organizationId);

    // for client route get organization_id from client record
    if (!organizationId) {
      if (req.params.id && req.baseUrl.includes("/clients")) {
        const { data: client, error } = await supabaseAdmin
          .from("clients")
          .select("organization_id")
          .eq("id", req.params.id)
          .single();

        if (error || !client) {
          return res.status(404).json({
            error: "Resource not found",
            message: "Client not found",
          });
        }

        organizationId = client.organization_id;
      }
      // TODO: add similar logic for other resources (invoices, contracts, etc.)
    }

    if (!organizationId) {
      return res.status(400).json({
        error: "Organization ID required",
        message:
          "Please provide organization_id in request or ensure resource belongs to an organization",
      });
    }
    // Check if user is a member of this organization
    const { data, error } = await supabaseAdmin
      .from("organization_members")
      .select("role")
      .eq("user_id", userId)
      .eq("organization_id", organizationId)
      .single();

    if (error || !data) {
      return res.status(403).json({
        error: "Access denied",
        message: "You are not a member of this organization",
      });
    }

    // Attach organization context to request
    req.userRole = data.role;
    req.organizationId = organizationId;

    next();
  } catch (error) {
    console.error("Organization membership check error:", error);
    return res.status(500).json({
      error: "Authorization error",
      message: "Failed to verify organization membership",
    });
  }
};

/**
 * Middleware factory to require specific roles
 * @param {string[]} allowedRoles - Array of allowed roles (e.g., ['org_admin', 'accountant'])
 * @returns {Function} Express middleware
 */
const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.userRole) {
      return res.status(403).json({
        error: "No role found",
        message: "Organization membership must be verified first",
      });
    }

    // Super admins have access to everything
    if (req.userRole === "super_admin") {
      return next();
    }

    if (!allowedRoles.includes(req.userRole)) {
      return res.status(403).json({
        error: "Insufficient permissions",
        message: `This action requires one of the following roles: ${allowedRoles.join(
          ", "
        )}`,
        required: allowedRoles,
        current: req.userRole,
      });
    }

    next();
  };
};

/**
 * Middleware to check if user has ANY organization membership
 * Used for endpoints that need user to belong to at least one organization
 */
const requireAnyOrgMembership = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { data, error } = await supabaseAdmin
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", userId)
      .limit(1);

    if (error || !data || data.length === 0) {
      return res.status(403).json({
        error: "No organization membership",
        message: "You must be a member of at least one organization",
      });
    }

    next();
  } catch (error) {
    console.error("Organization membership check error:", error);
    return res.status(500).json({
      error: "Authorization error",
      message: "Failed to verify organization membership",
    });
  }
};

/**
 * Middleware to verify user is accessing their own resource
 * Checks if :userId param matches authenticated user
 */
const checkOwnResource = (req, res, next) => {
  const targetUserId = req.params.userId;
  const currentUserId = req.user.id;

  if (targetUserId !== currentUserId) {
    return res.status(403).json({
      error: "Access denied",
      message: "You can only access your own resources",
    });
  }

  next();
};

module.exports = {
  checkOrgMembership,
  requireRole,
  requireAnyOrgMembership,
  checkOwnResource,
};
