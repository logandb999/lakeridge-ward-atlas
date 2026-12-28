import { AddressFilters } from './AddressFilters';
import { matchesPropertyFilters } from '../lib/propertyFilters';
import { matchesAffiliation } from '../lib/householdAffiliation';
import { AffiliationControls } from './AffiliationControls';
import { householdLabels } from '../lib/householdFlags';
import { mapCategory, mapCategoryTheme } from '../lib/mapCategories';
import { MapCategoryOptions } from './MapCategoryOptions';
import React from 'react';
import { Property, FilterState, WardRole } from '../types';
import { computePropertyStatus, getStatusTheme, formatDueDateLabel } from '../services/storageService';
import { WARD_ROLES, getRoleLabel } from '../data/roles';
import {
  Search,
  Filter,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  User,
  Compass,
  ArrowRight
} from 'lucide-react';

interface MapSidebarProps {
  properties: Property[];
  filter: FilterState;
  userName: string;
  onFilterChange: (updates: Partial<FilterState>) => void;
  onSelectProperty: (id: string) => void;
  onOpenAddProperty?: () => void;
}

export const MapSidebar: React.FC<MapSidebarProps> = ({
  properties,
  filter,
  userName,
  onFilterChange,
  onSelectProperty,
  onOpenAddProperty,
}) => {
  const filteredList = React.useMemo(() => properties.filter(p => matchesPropertyFilters(p, filter)), [properties, filter]);
  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-hidden">
      {/* Top Search & Filter Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 shrink-0 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Residential Atlas Navigator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select or search an address below to coordinate visits.
            </p>
          </div>
          {onOpenAddProperty && (
            <button
              onClick={onOpenAddProperty}
              className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shrink-0 shadow-xs flex items-center gap-1 transition-colors"
            >
              <span>+ Add Address</span>
            </button>
          )}
        </div>

        <AddressFilters filter={filter} onChange={onFilterChange} userName={userName} map />
      </div>

      {/* Property List in sidebar */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        <div className="text-xs text-slate-400 font-semibold px-1">
          MATCHING ADDRESSES ({filteredList.length})
        </div>

        {filteredList.length === 0 ? (
          properties.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-400">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No residential records yet
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto mb-4">
                All fake data has been removed. You can now add your own residential addresses or import records.
              </p>
              {onOpenAddProperty && (
                <button
                  onClick={onOpenAddProperty}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                >
                  + Add First Address
                </button>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              No properties match your current filters.
            </div>
          )
        ) : (
          filteredList.map(property => {
            const status = computePropertyStatus(property);
            const theme = mapCategoryTheme(property);
            const pending = property.followUps.filter(f => f.status === 'pending');

            return (
              <div
                key={property.id}
                onClick={() => onSelectProperty(property.id)}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/80 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-xs transition-all cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                    {property.address} {property.unit ? `· ${property.unit}` : ''}
                  </div>
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${theme.badgeBg}`}>
                    {theme.label}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mb-2">
                  {property.occupantSummary || 'Household name unknown'}
                </p>

                {pending.length > 0 ? (
                  <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                    <span className="truncate max-w-[170px] text-slate-700 dark:text-slate-300 font-medium">
                      {pending[0].title}
                    </span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                      {formatDueDateLabel(pending[0].dueDate)}
                    </span>
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span>No follow-up scheduled</span>
                    <span>{property.visitLogs.length} previous visits</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
