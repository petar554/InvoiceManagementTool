/**
 * Documents Routes
 * Handles document upload, retrieval, and management
 */

const express = require("express");
const multer = require("multer");
const { body, query, validationResult } = require("express-validator");
const { supabaseAdmin } = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");
const { checkOrgMembership } = require("../middleware/authorization");

const router = express.Router();

// =====================================================
// MULTER CONFIGURATION
// =====================================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB default
    files: 5, // Maximum 5 files per request
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = (
      process.env.ALLOWED_FILE_TYPES || "pdf,docx,doc,xml,jpg,jpeg,png"
    ).split(",");
    const fileExtension = file.originalname.split(".").pop().toLowerCase();

    if (allowedTypes.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `File type .${fileExtension} not allowed. Allowed types: ${allowedTypes.join(
            ", "
          )}`
        )
      );
    }
  },
});

// =====================================================
// VALIDATION MIDDLEWARE
// =====================================================

const validateInput = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: "Validation failed",
      details: errors.array(),
    });
  }
  next();
};

// =====================================================
// ROUTES
// =====================================================

/**
 * GET /api/documents
 * Get all documents for user's organization with pagination and filtering
 */
router.get(
  "/",
  requireAuth,
  checkOrgMembership,
  [
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("Page must be a positive integer"),
    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("Limit must be between 1 and 100"),
    query("type")
      .optional()
      .isIn(["faktura", "izvod", "ugovor", "undefined"])
      .withMessage("Invalid document type"),
    query("status")
      .optional()
      .isIn(["pending", "processed", "error"])
      .withMessage("Invalid document status"),
    query("search")
      .optional()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage("Search query must be between 1 and 100 characters"),
    query("sortField")
      .optional()
      .isIn([
        "created_at",
        "original_filename",
        "document_type",
        "document_status",
      ])
      .withMessage("Invalid sort field"),
    query("sortOrder")
      .optional()
      .isIn(["asc", "desc"])
      .withMessage("Invalid sort order"),
  ],
  validateInput,
  async (req, res, next) => {
    try {
      const {
        page = 1,
        limit = 20,
        type,
        status,
        search,
        startDate,
        endDate,
        sortField = "created_at",
        sortOrder = "desc",
      } = req.query;

      const offset = (page - 1) * limit;
      const organizationId = req.organizationId; // Set by checkOrgMembership middleware

      // Validate sort field to prevent SQL injection
      const allowedSortFields = [
        "created_at",
        "original_filename",
        "document_type",
        "document_status",
      ];
      const validSortField = allowedSortFields.includes(sortField)
        ? sortField
        : "created_at";
      const validSortOrder = sortOrder === "asc" ? true : false;

      let query = supabaseAdmin
        .from("dokumenti")
        .select(
          `
          id,
          filename,
          original_filename,
          document_type,
          document_status,
          extracted_data,
          file_size,
          mime_type,
          client_id,
          auto_assigned,
          assignment_confidence,
          created_at,
          updated_at,
          clients (
            id,
            name,
            tax_id
          )
        `,
          { count: "exact" }
        )
        .eq("organization_id", organizationId)
        .order(validSortField, { ascending: validSortOrder });

      // Apply filters
      if (type) {
        query = query.eq("document_type", type);
      }
      if (status) {
        query = query.eq("document_status", status);
      }
      if (startDate) {
        query = query.gte("created_at", startDate);
      }
      if (endDate) {
        query = query.lte("created_at", endDate);
      }

      // Apply search filter using ilike for case-insensitive search
      if (search) {
        query = query.or(
          `original_filename.ilike.%${search}%,filename.ilike.%${search}%`
        );
      }

      // Apply pagination and execute query
      const {
        data: documents,
        error,
        count: totalCount,
      } = await query.range(offset, offset + limit - 1);

      if (error) {
        console.error("Error fetching documents:", error);
        throw error;
      }

      res.json({
        success: true,
        documents: documents || [],
        currentPage: parseInt(page),
        totalPages: Math.ceil((totalCount || 0) / limit),
        totalCount: totalCount || 0,
        limit: parseInt(limit),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/documents/statistics
 * Get document statistics for dashboard
 * NOTE: Must be before /:id route to avoid matching "statistics" as an id
 */
router.get(
  "/statistics",
  requireAuth,
  checkOrgMembership,
  async (req, res, next) => {
    try {
      const organizationId = req.organizationId;

      // Get total documents
      const { count: totalDocs, error: totalError } = await supabaseAdmin
        .from("dokumenti")
        .select("*", { count: "exact", head: true })
        .eq("organization_id", organizationId);

      if (totalError) throw totalError;

      // Get by status
      const { data: statusData, error: statusError } = await supabaseAdmin
        .from("dokumenti")
        .select("document_status")
        .eq("organization_id", organizationId);

      if (statusError) throw statusError;

      const statusCounts = statusData.reduce((acc, doc) => {
        acc[doc.document_status] = (acc[doc.document_status] || 0) + 1;
        return acc;
      }, {});

      // Get by type
      const { data: typeData, error: typeError } = await supabaseAdmin
        .from("dokumenti")
        .select("document_type")
        .eq("organization_id", organizationId);

      if (typeError) throw typeError;

      const typeCounts = typeData.reduce((acc, doc) => {
        acc[doc.document_type] = (acc[doc.document_type] || 0) + 1;
        return acc;
      }, {});

      res.json({
        success: true,
        data: {
          total: totalDocs,
          byStatus: statusCounts,
          byType: typeCounts,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/documents/:id
 * Get single document by ID
 */
router.get("/:id", requireAuth, checkOrgMembership, async (req, res, next) => {
  try {
    const { id } = req.params;
    const organizationId = req.organizationId;

    const { data: document, error } = await supabaseAdmin
      .from("dokumenti")
      .select(
        `
        *,
        clients (
          id,
          name,
          tax_id,
          email,
          phone
        )
      `
      )
      .eq("id", id)
      .eq("organization_id", organizationId)
      .single();

    if (error || !document) {
      return res.status(404).json({
        success: false,
        error: "Document not found",
      });
    }

    res.json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/documents/upload
 * Upload new document(s)
 */
router.post(
  "/upload",
  requireAuth,
  checkOrgMembership,
  upload.array("documents", 5),
  async (req, res, next) => {
    console.log("📤 UPLOAD ENDPOINT HIT");
    console.log("Files received:", req.files?.length || 0);
    console.log("Organization ID:", req.organizationId);
    console.log("User ID:", req.user?.id);

    try {
      // Validate files
      if (!req.files || req.files.length === 0) {
        console.log("❌ No files uploaded");
        return res.status(400).json({
          success: false,
          error: "No files uploaded",
          message: "Please ensure files are sent with field name 'documents'",
        });
      }

      const organizationId = req.organizationId;
      const userId = req.user.id;
      const uploadedDocuments = [];
      const errors = [];

      console.log(
        `Processing ${req.files.length} files for org ${organizationId}`
      );

      for (const file of req.files) {
        try {
          console.log(
            `📄 Processing: ${file.originalname} (${file.mimetype}, ${file.size} bytes)`
          );

          // Generate unique filename
          const timestamp = Date.now();
          const randomString = Math.random().toString(36).substring(2, 15);
          const fileExtension = file.originalname.split(".").pop();
          const filename = `${timestamp}_${randomString}.${fileExtension}`;

          // Multi-tenant storage path: organization_id/filename
          const filePath = `${organizationId}/${filename}`;

          console.log(`📁 Storage path: ${filePath}`);

          // Upload to Supabase Storage
          const { data: uploadData, error: uploadError } =
            await supabaseAdmin.storage
              .from("documents")
              .upload(filePath, file.buffer, {
                contentType: file.mimetype,
                cacheControl: "3600",
              });

          if (uploadError) {
            console.error("Storage upload error:", uploadError);
            throw uploadError;
          }

          console.log("✅ File uploaded to storage:", uploadData.path);

          // Insert document metadata into database
          const { data: documentData, error: dbError } = await supabaseAdmin
            .from("dokumenti")
            .insert({
              organization_id: organizationId,
              filename,
              original_filename: file.originalname,
              file_path: uploadData.path,
              file_size: file.size,
              mime_type: file.mimetype,
              created_by: userId,
              document_type: "undefined",
              document_status: "pending",
              auto_assigned: false,
              assignment_confidence: 0.0,
            })
            .select()
            .single();

          if (dbError) {
            console.error("❌ Database error:", dbError);
            // Clean up uploaded file if database insert fails
            await supabaseAdmin.storage
              .from("documents")
              .remove([filePath])
              .catch((err) => console.error("Cleanup error:", err));
            throw dbError;
          }

          console.log("✅ Document saved to database:", documentData.id);
          uploadedDocuments.push(documentData);
        } catch (fileError) {
          console.error(`❌ Error processing ${file.originalname}:`, fileError);
          errors.push({
            filename: file.originalname,
            error: fileError.message,
          });
        }
      }

      if (uploadedDocuments.length === 0) {
        return res.status(500).json({
          success: false,
          error: "Failed to process any files",
          details: errors,
        });
      }

      console.log(
        `✅ Successfully uploaded ${uploadedDocuments.length} document(s)`
      );

      res.status(201).json({
        success: true,
        message: `Successfully uploaded ${uploadedDocuments.length} document(s)`,
        data: uploadedDocuments,
        errors: errors.length > 0 ? errors : undefined,
      });
    } catch (error) {
      console.error("❌ Upload endpoint error:", error);
      next(error);
    }
  }
);

/**
 * PUT /api/documents/:id
 * Update document metadata
 */
router.put(
  "/:id",
  requireAuth,
  checkOrgMembership,
  [
    body("document_type")
      .optional()
      .isIn(["faktura", "izvod", "ugovor", "undefined"]),
    body("document_status").optional().isIn(["pending", "processed", "error"]),
    body("client_id").optional().isUUID(),
    body("notes").optional().isString(),
  ],
  validateInput,
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const organizationId = req.organizationId;
      const updates = req.body;

      // Verify document belongs to organization
      const { data: existingDoc, error: fetchError } = await supabaseAdmin
        .from("dokumenti")
        .select("id")
        .eq("id", id)
        .eq("organization_id", organizationId)
        .single();

      if (fetchError || !existingDoc) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      // Update document
      const { data: updatedDoc, error: updateError } = await supabaseAdmin
        .from("dokumenti")
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("organization_id", organizationId)
        .select()
        .single();

      if (updateError) {
        throw updateError;
      }

      res.json({
        success: true,
        data: updatedDoc,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/documents/:id
 * Delete document
 */
router.delete(
  "/:id",
  requireAuth,
  checkOrgMembership,
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const organizationId = req.organizationId;

      // Get document info first
      const { data: document, error: fetchError } = await supabaseAdmin
        .from("dokumenti")
        .select("file_path")
        .eq("id", id)
        .eq("organization_id", organizationId)
        .single();

      if (fetchError || !document) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      // Delete from storage
      if (document.file_path) {
        const { error: storageError } = await supabaseAdmin.storage
          .from("documents")
          .remove([document.file_path]);

        if (storageError) {
          console.error("Error deleting file from storage:", storageError);
          // Continue with database deletion even if storage deletion fails
        }
      }

      // Delete from database
      const { error: deleteError } = await supabaseAdmin
        .from("dokumenti")
        .delete()
        .eq("id", id)
        .eq("organization_id", organizationId);

      if (deleteError) {
        throw deleteError;
      }

      res.json({
        success: true,
        message: "Document deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/documents/:id/download
 * Get document download URL
 */
router.get(
  "/:id/download",
  requireAuth,
  checkOrgMembership,
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const organizationId = req.organizationId;

      // Get document info
      const { data: document, error } = await supabaseAdmin
        .from("dokumenti")
        .select("file_path, original_filename, mime_type")
        .eq("id", id)
        .eq("organization_id", organizationId)
        .single();

      if (error || !document) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      // Generate signed URL for download (1 hour expiry)
      const { data: signedUrl, error: urlError } = await supabaseAdmin.storage
        .from("documents")
        .createSignedUrl(document.file_path, 3600);

      if (urlError) {
        throw urlError;
      }

      res.json({
        success: true,
        data: {
          downloadUrl: signedUrl.signedUrl,
          filename: document.original_filename,
          mimeType: document.mime_type,
          expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
