import { useState, useRef, useEffect } from "react";
import { useOrganization } from "../contexts/OrganizationContext";
import {
  ChevronDownIcon,
  BuildingOfficeIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";

const OrganizationSelector = () => {
  const { currentOrganization, organizations, loading, switchOrganization } =
    useOrganization();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectOrganization = (orgId) => {
    switchOrganization(orgId);
    setIsOpen(false);
  };

  const getSubscriptionBadge = (tier) => {
    const badges = {
      trial: { text: "Trial", color: "bg-yellow-100 text-yellow-800" },
      starter: { text: "Starter", color: "bg-blue-100 text-blue-800" },
      professional: { text: "Pro", color: "bg-purple-100 text-purple-800" },
      business: { text: "Business", color: "bg-green-100 text-green-800" },
      enterprise: { text: "Enterprise", color: "bg-gray-100 text-gray-800" },
    };
    return badges[tier] || badges.starter;
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg animate-pulse">
        <div className="w-5 h-5 bg-gray-300 rounded"></div>
        <div className="w-32 h-4 bg-gray-300 rounded"></div>
      </div>
    );
  }

  if (organizations.length === 0) {
    return (
      <div className="text-sm text-gray-500 px-3 py-2">No organizations</div>
    );
  }

  // if only one organization, show it without dropdown
  if (organizations.length === 1) {
    const org = organizations[0];
    const badge = getSubscriptionBadge(org.subscription_tier);

    return (
      <div className="flex items-center gap-3 px-3 py-2 bg-white border border-gray-200 rounded-lg">
        <BuildingOfficeIcon className="w-5 h-5 text-gray-500" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">
            {org.name}
          </p>
          <p className="text-xs text-gray-500 truncate">{org.email}</p>
        </div>
        <span
          className={`px-2 py-1 text-xs font-medium rounded-full ${badge.color}`}
        >
          {badge.text}
        </span>
      </div>
    );
  }

  const currentBadge = currentOrganization
    ? getSubscriptionBadge(currentOrganization.subscription_tier)
    : null;

  return (
    <div className="relative" ref={dropdownRef}>
      {/* selector button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-3 w-full px-3 py-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
      >
        <BuildingOfficeIcon className="w-5 h-5 text-gray-500 flex-shrink-0" />

        {currentOrganization ? (
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-medium text-gray-900 truncate">
              {currentOrganization.name}
            </p>
            <p className="text-xs text-gray-500 truncate">
              {currentOrganization.email}
            </p>
          </div>
        ) : (
          <span className="flex-1 text-sm text-gray-500">
            Select organization
          </span>
        )}

        {currentBadge && (
          <span
            className={`px-2 py-1 text-xs font-medium rounded-full ${currentBadge.color}`}
          >
            {currentBadge.text}
          </span>
        )}

        <ChevronDownIcon
          className={`w-4 h-4 text-gray-500 transition-transform flex-shrink-0 ${
            isOpen ? "transform rotate-180" : ""
          }`}
        />
      </button>

      {/* dropdown menu */}
      {isOpen && (
        <div className="absolute z-50 mt-2 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-96 overflow-y-auto">
          {organizations.map((org) => {
            const isSelected = currentOrganization?.id === org.id;
            const badge = getSubscriptionBadge(org.subscription_tier);

            return (
              <button
                key={org.id}
                onClick={() => handleSelectOrganization(org.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-b-0 ${
                  isSelected ? "bg-blue-50" : ""
                }`}
              >
                <BuildingOfficeIcon className="w-5 h-5 text-gray-400 flex-shrink-0" />

                <div className="flex-1 min-w-0 text-left">
                  <p
                    className={`text-sm font-medium truncate ${
                      isSelected ? "text-blue-900" : "text-gray-900"
                    }`}
                  >
                    {org.name}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{org.email}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Role: <span className="font-medium">{org.user_role}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <span
                    className={`px-2 py-1 text-xs font-medium rounded-full ${badge.color}`}
                  >
                    {badge.text}
                  </span>

                  {isSelected && (
                    <CheckIcon className="w-5 h-5 text-blue-600" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OrganizationSelector;
