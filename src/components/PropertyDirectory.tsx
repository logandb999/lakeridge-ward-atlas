import { AddressFilters } from './AddressFilters';
import { matchesPropertyFilters } from '../lib/propertyFilters';
import { mapCategory, mapCategoryTheme } from '../lib/mapCategories';
import { MapCategoryOptions } from './MapCategoryOptions';
import { UnknownMembersList } from './UnknownMembersList';
import type { UpdateUnknownMember } from './UnknownMemberCard';
import React, { useState, useMemo } from 'react';
import { Property, FilterState, WardRole } from '../types';
import { computePropertyStatus, getStatusTheme, formatDueDateLabel } from '../services/storageService';
import { getRoleLabel } from '../data/roles';
import { HouseholdFlags } from './HouseholdFlags';
import { HOUSEHOLD_FLAGS, householdLabels } from '../lib/householdFlags';
import { HouseholdImportPanel } from './HouseholdImportPanel';
import {
  Search,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  User,
  Key,
  Filter,
  ArrowRight,
  Home
} from 'lucide-react';

interface PropertyDirectoryProps {
  properties: Property[];
  filter: FilterState;
  onFilterChange: (updates: Partial<FilterState>) => void;
  userName: string;
  onSelectProperty: (propertyId: string) => void;
  onNavigateToMap: () => void;
  onUpdateMember: UpdateUnknownMember;
  onOpenAddProperty?: () => void;
}

export const PropertyDirectory: React.FC<PropertyDirectoryProps> = ({
  properties,
  filter, onFilterChange, userName,
  onSelectProperty,
  onNavigateToMap,
  onUpdateMember,
  onOpenAddProperty,
}) => {
  const [showUnknown, setShowUnknown] = useState(false);
  const filteredProperties = useMemo(() => properties.filter(p => matchesPropertyFilters(p, filter)), [properties,filter]);

  const handleSelect = (propertyId: string) => {
    onSelectProperty(propertyId);
    onNavigateToMap();
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <div className="p-3 sm:p-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2"><h1 className="text-xl font-bold">Addresses</h1><span className="text-xs text-slate-500">{filteredProperties.length} of {properties.length}</span></div>
        <button aria-pressed={showUnknown} onClick={() => setShowUnknown(!showUnknown)} className="min-h-11 rounded-lg border border-purple-300 px-3 py-2 text-sm font-semibold text-purple-700 dark:text-purple-300">{showUnknown ? 'Back to addresses' : 'Unknown members ('+properties.reduce((count, p) => count + (p.unknownMembers?.length ?? 0), 0)+')'}</button>
        {!showUnknown && <AddressFilters filter={filter} onChange={onFilterChange} userName={userName} onAdd={onOpenAddProperty} />}
      </div>
      {showUnknown ? <UnknownMembersList properties={properties} onSelectProperty={handleSelect} onUpdateMember={onUpdateMember} /> : <>
      {/* Directory Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {filteredProperties.length === 0 ? (
          properties.length === 0 ? (
            <div className="py-20 px-4 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center mx-auto mb-4 text-blue-600 dark:text-blue-400">
                <MapPin className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                No Residential Records Yet
              </h2>
              <p className="text-xs text-slate-500 mt-1 mb-6 leading-relaxed">
                All sample data has been removed. You have a clean atlas ready for your ward&apos;s real residential addresses.
              </p>
              {onOpenAddProperty && (
                <button
                  onClick={onOpenAddProperty}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-xs transition-colors"
                >
                  + Add First Residential Address
                </button>
              )}
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-slate-400">
              No addresses match your active search and filter criteria.
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProperties.map(property => {
              const status = computePropertyStatus(property);
            const theme = mapCategoryTheme(property);
            const pending = property.followUps.filter(f => f.status === 'pending');

            return (
              <div
                key={property.id}
                onClick={() => handleSelect(property.id)}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  {/* Top metadata strip */}
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                    <span className={`font-semibold px-2 py-0.5 rounded ${theme.badgeBg}`}>
                      {theme.label}
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      {property.parcelNumber}
                    </span>
                  </div>

                  {/* Address */}
                  <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {property.address}
                  </h3>
                  {property.unit && (
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {property.unit}
                    </p>
                  )}

                  {/* Occupant */}
                  <div className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                    <User className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{property.directoryEvidence?.status === 'not_listed' ? 'Previously listed: ' : ''}{property.occupantSummary || 'Household name unknown'}</span>
                  </div>

                  <HouseholdFlags property={property} />
                  {/* Access note if any */}
                  {property.accessNotes && (
                    <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
                      <Key className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span className="line-clamp-1 italic">{property.accessNotes}</span>
                    </div>
                  )}

                  {/* Tags */}
                  {property.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {property.tags.slice(0, 3).map(tag => (
                        <span
                          key={tag}
                          className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        >
                          {tag}
                        </span>
                      ))}
                      {property.tags.length > 3 && (
                        <span className="text-[10px] text-slate-400 self-center">
                          +{property.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Footer Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      <strong className="text-slate-800 dark:text-slate-200">{pending.length}</strong> follow-ups
                    </span>
                    <span>·</span>
                    <span>
                      <strong className="text-slate-800 dark:text-slate-200">{property.visitLogs.length}</strong> visits
                    </span>
                  </div>

                  <span className="text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>View</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
      </>}
    </div>
  );
};
