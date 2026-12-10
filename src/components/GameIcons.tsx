import React from 'react';
import type { BuildingCategory, ItemCategory } from '../types/catalog';

export const KNOWN_ITEM_ICON_IDS = [
  'titanium-ore',
  'wolfram-ore',
  'calcium-ore',
  'helium-3',
  'sulfur',
  'crude-oil',
  'ignitium',
  'meteor-heart',
  'titanium-bar',
  'wolfram-bar',
  'calcium-block',
  'ceramics',
  'synthetic-silicon',
  'titanium-plate',
  'wolfram-wire',
  'electronics',
  'valves',
  'batteries',
  'hardening-agent',
  'turbines',
  'accumulators',
  'reinforced-housing',
  'ubertitanium',
  'goethite-ore',
  'wolfram-powder',
  'calcium-powder',
  'calcite-sheets',
  'glass',
  'chemicals',
  'sulfuric-acid',
  'pressurized-helium',
  'liquid-helium',
  'refined-oil',
  'goethite-ingot',
  'goethite-powder',
  'synthetic-resin',
  'epoxy',
  'organic-compound',
  'plastic',
  'aerogel',
  'basic-fuel',
  'basic-building-material',
  'titanium-rod',
  'titanium-sheet',
  'titanium-beam',
  'wolfram-plate',
  'titanium-housing',
  'heat-resistant-sheet',
  'tube',
  'rotor',
  'stator',
  'inductor',
  'stabilizer',
  'applicator',
  'supermagnet',
  'impeller',
  'nozzle',
  'electromagnetic-coil',
  'pump',
  'nanofibre',
  'lens',
  'intermediate-building-material',
  'pistol-ammo',
  'standard-ammo',
  'shotgun-ammo',
  'heavy-ammo',
  'generator',
  'electromagnet',
  'pressure-tank',
  'resonator',
  'condenser',
  'laser-emitter',
  'scanner',
  'ion-injector',
  'quartz-ore',
  'star-tears',
  'oxallop',
  'sulheart',
  'glowcap',
  'prism-herb',
  'grubbler',
  'coralion-egg',
  'coralion-meat',
  'hydrobulb',
  'polifruit',
  'figler',
  'hydrolite',
  'titanoferrite-ingot',
  'wolfram-steel-ingot',
  'goethite-lattice',
  'elementary-building-material',
  'quartz-building-material',
  'biofilament',
  'uberfilament',
  'pseudorubber-insulator',
  'reinforced-frame',
  'heat-shield',
  'scaffolding',
  'superconductor',
  'arc-reactor',
  'antimatter-generator',
  'aqua-bar',
  'aqua-fluid',
  'aqua-gel',
  'aqua-chew',
  'aqua-block-capsules',
  'aqua-stim-shards',
  'calorie-bar',
  'calorie-fluid',
  'calorie-gel',
  'calorie-chew',
  'calorie-block-capsules',
  'calorie-stim-shards',
  'nutri-bar',
  'nutri-fluid',
  'nutri-gel',
  'nutri-chew',
  'nutri-block-capsules',
  'nutri-stim-shards',
  'polisnack',
  'clear-capsules',
  'energy-boost-capsules',
  'energy-boost-chew',
  'energy-stim-shards',
  'health-shards',
  'star-bites',
  'regen-capsules',
  'sulbon',
  'antidote-fluid',
  'antidote-gel',
  'antidote-shards',
  'corrosion-res-plasm',
  'drain-res-plasm',
  'infection-res-plasm',
  'termo-res-plasm',
  'anti-radiation-covers',
  'launcher-ammo',
  'frag-grenade',
  'incendiary-grenade',
  'mar-9-phantom',
  'm175-grim',
  'slams-12',
  'grenade-launcher',
  'lem-module',
  'data-points',
  'war-bonds',
] as const;

export const KNOWN_BUILDING_ICON_IDS = [
  'ore-excavator',
  'helium-extractor',
  'sulfur-extractor',
  'oil-extractor',
  'laser-drill',
  'sonic-drill',
  'smelter',
  'furnace',
  'pyro-forge',
  'refinery',
  'compounder',
  'chemical-generator',
  'fabricator',
  'assembler',
  'mega-press',
  'facturer',
  'basic-item-printer',
  'equipment-upgrade-station',
  'food-station',
  'solar-generator',
  'wind-turbine',
  'thermal-power-generator',
  'base-core-amplifier',
  'storage-depot',
  'orbital-cargo-launcher',
  'rail-modulator',
  'rail-connector-4way',
  'rail-connector-circle',
  'defense-turret',
  'foundation-platform',
] as const;

/**
 * Renders the inner 24x24 vector glyph for a StarRupture item.
 * Usable both inside standalone <svg> (via ItemIcon) and nested <svg> on SVG canvases.
 */
function renderItemPaths(itemId: string, category?: ItemCategory): React.ReactNode {
  switch (itemId) {
    case 'titanium-ore':
      return (
        <>
          <polygon points="4,16 7,7 14,5 20,10 18,18 10,20" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.4" />
          <polygon points="7,7 14,5 12,13 5,14" fill="#cbd5e1" opacity="0.85" />
          <polygon points="12,13 20,10 18,18 10,20" fill="#64748b" />
          <circle cx="15" cy="9" r="1.4" fill="#38bdf8" />
        </>
      );
    case 'wolfram-ore':
      return (
        <>
          <polygon points="3,15 8,5 15,6 21,12 17,19 8,19" fill="#52525b" stroke="#f59e0b" strokeWidth="1.3" />
          <polygon points="8,5 15,6 13,13 6,12" fill="#71717a" />
          <path d="M9 14 L14 10 L16 15" fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'calcium-ore':
      return (
        <>
          <polygon points="4,17 6,9 12,5 19,8 20,16 13,20" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.3" />
          <polygon points="6,9 12,5 13,12 7,15" fill="#f8fafc" />
          <polygon points="13,12 19,8 20,16 13,20" fill="#cbd5e1" />
        </>
      );
    case 'helium-3':
      return (
        <>
          <rect x="6" y="6" width="12" height="14" rx="4" fill="#3b0764" stroke="#c084fc" strokeWidth="1.5" />
          <rect x="9" y="3" width="6" height="3" rx="1" fill="#a855f7" />
          <circle cx="12" cy="13" r="3.5" fill="#e879f9" opacity="0.85" />
          <circle cx="11" cy="12" r="1.2" fill="#ffffff" />
        </>
      );
    case 'sulfur':
      return (
        <>
          <polygon points="12,3 17,11 14,20 10,20 7,11" fill="#eab308" stroke="#fef08a" strokeWidth="1.2" />
          <polygon points="5,13 9,10 10,19 5,19" fill="#ca8a04" stroke="#fde047" strokeWidth="1" />
          <polygon points="19,13 15,10 14,19 19,19" fill="#facc15" stroke="#fef08a" strokeWidth="1" />
        </>
      );
    case 'crude-oil':
      return (
        <>
          <path d="M12 3 C12 3 5.5 10.5 5.5 14.5 C5.5 18.2 8.4 21 12 21 C15.6 21 18.5 18.2 18.5 14.5 C18.5 10.5 12 3 12 3 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
          <path d="M9 15 C9 13 10.2 11 11 10" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case 'ignitium':
      return (
        <>
          <polygon points="12,2 18,9 15,21 9,21 6,9" fill="#ea580c" stroke="#fed7aa" strokeWidth="1.3" />
          <polygon points="12,5 15,10 12,18 9,10" fill="#fde047" />
        </>
      );
    case 'meteor-heart':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" fill="#7f1d1d" stroke="#fb923c" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4.5" fill="#f97316" />
          <circle cx="12" cy="12" r="2" fill="#fef08a" />
          <path d="M12 3.5 L12 6 M12 18 L12 20.5 M3.5 12 L6 12 M18 12 L20.5 12" stroke="#fdba74" strokeWidth="1.3" />
        </>
      );
    case 'titanium-bar':
      return (
        <>
          <polygon points="4,15 8,8 20,8 16,15" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="1.2" />
          <polygon points="4,15 16,15 16,18 4,18" fill="#64748b" />
          <polygon points="16,15 20,8 20,11 16,18" fill="#475569" />
        </>
      );
    case 'wolfram-bar':
      return (
        <>
          <polygon points="4,15 8,8 20,8 16,15" fill="#71717a" stroke="#fbbf24" strokeWidth="1.2" />
          <polygon points="4,15 16,15 16,18 4,18" fill="#3f3f46" />
          <polygon points="16,15 20,8 20,11 16,18" fill="#27272a" />
          <line x1="9" y1="11.5" x2="15" y2="11.5" stroke="#fbbf24" strokeWidth="1.3" />
        </>
      );
    case 'calcium-block':
      return (
        <>
          <polygon points="12,4 20,8 12,12 4,8" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.1" />
          <polygon points="4,8 12,12 12,20 4,16" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.1" />
          <polygon points="20,8 12,12 12,20 20,16" fill="#94a3b8" stroke="#64748b" strokeWidth="1.1" />
        </>
      );
    case 'ceramics':
      return (
        <>
          <rect x="4" y="5" width="11" height="11" rx="2" fill="#fed7aa" stroke="#f97316" strokeWidth="1.3" />
          <rect x="9" y="8" width="11" height="11" rx="2" fill="#fff7ed" stroke="#ea580c" strokeWidth="1.3" />
          <line x1="11.5" y1="11.5" x2="17.5" y2="11.5" stroke="#fb923c" strokeWidth="1.2" />
        </>
      );
    case 'synthetic-silicon':
      return (
        <>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="#0f766e" stroke="#2dd4bf" strokeWidth="1.4" />
          <path d="M8 9 H16 M8 12 H16 M8 15 H16 M12 7 V17" stroke="#99f6e4" strokeWidth="1.1" />
        </>
      );
    case 'titanium-plate':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.4" />
          <rect x="6.5" y="7.5" width="11" height="9" rx="1" fill="#94a3b8" />
          <circle cx="7" cy="8" r="1" fill="#0f172a" />
          <circle cx="17" cy="8" r="1" fill="#0f172a" />
          <circle cx="7" cy="16" r="1" fill="#0f172a" />
          <circle cx="17" cy="16" r="1" fill="#0f172a" />
        </>
      );
    case 'wolfram-wire':
      return (
        <>
          <ellipse cx="12" cy="12" rx="7.5" ry="7.5" fill="none" stroke="#f59e0b" strokeWidth="2.2" />
          <ellipse cx="12" cy="12" rx="4.5" ry="4.5" fill="none" stroke="#fde047" strokeWidth="1.6" />
          <line x1="17" y1="16" x2="21" y2="20" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'electronics':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#065f46" stroke="#34d399" strokeWidth="1.4" />
          <rect x="8.5" y="8.5" width="7" height="7" rx="1" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.2" />
          <path d="M10 4 V8.5 M14 4 V8.5 M10 15.5 V20 M14 15.5 V20 M4 12 H8.5 M15.5 12 H20" stroke="#6ee7b7" strokeWidth="1.2" />
        </>
      );
    case 'valves':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="#38bdf8" strokeWidth="2.4" />
          <circle cx="12" cy="12" r="2.6" fill="#e0f2fe" />
          <path d="M12 4.5 V19.5 M4.5 12 H19.5" stroke="#7dd3fc" strokeWidth="1.8" />
        </>
      );
    case 'batteries':
      return (
        <>
          <rect x="6" y="6" width="12" height="15" rx="2" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" />
          <rect x="9.5" y="3" width="5" height="3" rx="0.8" fill="#93c5fd" />
          <polygon points="13,9 9.5,14 12.2,14 11,18.5 14.8,13 12,13" fill="#fde047" />
        </>
      );
    case 'hardening-agent':
      return (
        <>
          <path d="M9.5 3 H14.5 V8 L19 17.5 C19.6 19 18.5 20.5 17 20.5 H7 C5.5 20.5 4.4 19 5 17.5 L9.5 8 Z" fill="#134e4a" stroke="#2dd4bf" strokeWidth="1.4" />
          <path d="M7.2 15.5 H16.8 L18.2 18.5 C18.4 19.2 17.9 19.8 17 19.8 H7 C6.1 19.8 5.6 19.2 5.8 18.5 Z" fill="#14b8a6" />
        </>
      );
    case 'turbines':
      return (
        <>
          <circle cx="12" cy="12" r="8.5" fill="#1e293b" stroke="#22d3ee" strokeWidth="1.4" />
          <path d="M12 12 L12 4.5 C15 5 16 8 12 12 Z" fill="#38bdf8" />
          <path d="M12 12 L18.5 15.8 C16.5 18.2 13.5 17.5 12 12 Z" fill="#38bdf8" />
          <path d="M12 12 L5.5 15.8 C4.5 13 6.5 10.5 12 12 Z" fill="#38bdf8" />
          <circle cx="12" cy="12" r="2.2" fill="#f8fafc" />
        </>
      );
    case 'accumulators':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2.5" fill="#312e81" stroke="#818cf8" strokeWidth="1.5" />
          <path d="M7 9 H17 M7 12 H17 M7 15 H17" stroke="#22d3ee" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.5" fill="#fde047" />
        </>
      );
    case 'reinforced-housing':
      return (
        <>
          <polygon points="12,2.5 20,6.5 19,15.5 12,21.5 5,15.5 4,6.5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.6" />
          <polygon points="12,6 16.5,8.5 16,14 12,17.5 8,14 7.5,8.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="12" cy="11.5" r="2" fill="#22d3ee" />
        </>
      );
    case 'ubertitanium':
      return (
        <>
          <polygon points="4,15 8,7 20,7 16,15" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.3" />
          <polygon points="4,15 16,15 16,19 4,19" fill="#0284c7" />
          <polygon points="16,15 20,7 20,11 16,19" fill="#0369a1" />
          <path d="M10 9.5 L12 12.5 L14 9.5" fill="none" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case 'goethite-ore':
      return (
        <>
          <polygon points="4,16 7,6 15,5 20,11 17,19 8,19" fill="#7c2d12" stroke="#fb923c" strokeWidth="1.3" />
          <polygon points="7,6 15,5 13,12 6,13" fill="#b45309" />
          <circle cx="14" cy="14" r="1.5" fill="#fdba74" />
        </>
      );
    case 'wolfram-powder':
      return (
        <>
          <path d="M4 18 Q12 7 20 18 Z" fill="#71717a" stroke="#fbbf24" strokeWidth="1.3" />
          <circle cx="10" cy="15" r="1" fill="#fde047" />
          <circle cx="14" cy="14" r="1" fill="#fde047" />
          <circle cx="12" cy="11.5" r="0.9" fill="#f59e0b" />
        </>
      );
    case 'calcium-powder':
      return (
        <>
          <path d="M4 18 Q12 7 20 18 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.3" />
          <circle cx="10" cy="15" r="1" fill="#ffffff" />
          <circle cx="14" cy="14" r="1" fill="#ffffff" />
        </>
      );
    case 'calcite-sheets':
      return (
        <>
          <polygon points="4,14 12,9 20,14 12,19" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.1" />
          <polygon points="4,10 12,5 20,10 12,15" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.1" />
        </>
      );
    case 'glass':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" fill="rgba(56,189,248,0.22)" stroke="#7dd3fc" strokeWidth="1.5" />
          <line x1="7" y1="15" x2="15" y2="7" stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="11" y1="16" x2="16" y2="11" stroke="#bae6fd" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
    case 'chemicals':
      return (
        <>
          <rect x="5" y="7" width="14" height="13" rx="3" fill="#064e3b" stroke="#34d399" strokeWidth="1.4" />
          <rect x="9" y="3" width="6" height="4" rx="1" fill="#10b981" />
          <circle cx="10" cy="14" r="1.8" fill="#6ee7b7" />
          <circle cx="14.5" cy="12.5" r="1.3" fill="#a7f3d0" />
        </>
      );
    case 'sulfuric-acid':
      return (
        <>
          <path d="M12 3 C12 3 6 10 6 14.5 C6 18 8.7 20.8 12 20.8 C15.3 20.8 18 18 18 14.5 C18 10 12 3 12 3 Z" fill="#a16207" stroke="#fef08a" strokeWidth="1.4" />
          <circle cx="10.5" cy="15" r="1.8" fill="#fde047" />
        </>
      );
    case 'pressurized-helium':
      return (
        <>
          <rect x="5" y="5" width="14" height="15" rx="4" fill="#581c87" stroke="#e879f9" strokeWidth="1.5" />
          <rect x="8.5" y="2.5" width="7" height="3" rx="1" fill="#c084fc" />
          <path d="M8 10 H16 M8 14 H16" stroke="#f5d0fe" strokeWidth="1.5" />
        </>
      );
    case 'liquid-helium':
      return (
        <>
          <circle cx="12" cy="12.5" r="8" fill="#4c1d95" stroke="#a78bfa" strokeWidth="1.5" />
          <path d="M6 14 Q9 11 12 14 T18 14" fill="none" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="12" cy="9" r="1.6" fill="#e0f2fe" />
        </>
      );
    case 'refined-oil':
      return (
        <>
          <rect x="6" y="4" width="12" height="16" rx="2" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.4" />
          <line x1="6" y1="9" x2="18" y2="9" stroke="#f59e0b" strokeWidth="1.2" />
          <line x1="6" y1="15" x2="18" y2="15" stroke="#f59e0b" strokeWidth="1.2" />
          <circle cx="12" cy="12" r="2" fill="#fbbf24" />
        </>
      );
    case 'goethite-ingot':
      return (
        <>
          <polygon points="4,15 8,8 20,8 16,15" fill="#b45309" stroke="#fed7aa" strokeWidth="1.2" />
          <polygon points="4,15 16,15 16,18 4,18" fill="#7c2d12" />
          <polygon points="16,15 20,8 20,11 16,18" fill="#431407" />
        </>
      );
    case 'goethite-powder':
      return (
        <>
          <path d="M4 18 Q12 7 20 18 Z" fill="#9a3412" stroke="#fdba74" strokeWidth="1.3" />
          <circle cx="11" cy="15" r="1" fill="#fed7aa" />
          <circle cx="14" cy="14" r="1" fill="#fb923c" />
        </>
      );
    case 'synthetic-resin':
      return (
        <>
          <polygon points="12,3 19,8 17,19 7,19 5,8" fill="#b45309" stroke="#fde68a" strokeWidth="1.3" />
          <circle cx="11" cy="11" r="2.2" fill="#fbbf24" opacity="0.8" />
        </>
      );
    case 'epoxy':
      return (
        <>
          <rect x="4" y="6" width="7" height="13" rx="2" fill="#0369a1" stroke="#7dd3fc" strokeWidth="1.3" />
          <rect x="13" y="6" width="7" height="13" rx="2" fill="#b45309" stroke="#fde047" strokeWidth="1.3" />
          <path d="M7.5 6 V4 M16.5 6 V4" stroke="#e2e8f0" strokeWidth="1.5" />
        </>
      );
    case 'organic-compound':
      return (
        <>
          <polygon points="12,4 18,7.5 18,14.5 12,18 6,14.5 6,7.5" fill="#14532d" stroke="#4ade80" strokeWidth="1.4" />
          <circle cx="12" cy="11" r="2.5" fill="#86efac" />
        </>
      );
    case 'plastic':
      return (
        <>
          <rect x="4" y="6" width="16" height="12" rx="3" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="1.4" />
          <path d="M8 10 H16 M8 14 H13" stroke="#0284c7" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case 'aerogel':
      return (
        <>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="rgba(125,211,252,0.28)" stroke="#bae6fd" strokeWidth="1.4" />
          <polygon points="12,7 16,9.5 16,14.5 12,17 8,14.5 8,9.5" fill="rgba(56,189,248,0.45)" />
        </>
      );
    case 'basic-fuel':
      return (
        <>
          <rect x="5" y="5" width="14" height="15" rx="2.5" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.4" />
          <path d="M12 8 C14 10.5 14.5 12.2 14.5 13.5 C14.5 15 13.4 16 12 16 C10.6 16 9.5 15 9.5 13.5 C9.5 12.2 10 10.5 12 8 Z" fill="#fde047" />
        </>
      );
    case 'basic-building-material':
      return (
        <>
          <rect x="4" y="12" width="7" height="7" rx="1" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.2" />
          <rect x="13" y="12" width="7" height="7" rx="1" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.2" />
          <rect x="8.5" y="4" width="7" height="7" rx="1" fill="#94a3b8" stroke="#f8fafc" strokeWidth="1.2" />
        </>
      );
    case 'titanium-rod':
      return (
        <>
          <line x1="5" y1="19" x2="19" y2="5" stroke="#cbd5e1" strokeWidth="4.2" strokeLinecap="round" />
          <line x1="6" y1="18" x2="18" y2="6" stroke="#f8fafc" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    case 'titanium-sheet':
      return (
        <>
          <polygon points="3,14 9,6 21,6 15,14" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.3" />
          <polygon points="3,17 9,9 21,9 15,17" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.85" />
        </>
      );
    case 'titanium-beam':
      return (
        <>
          <path d="M5 5 H19 V8 H14 V16 H19 V19 H5 V16 H10 V8 H5 Z" fill="#94a3b8" stroke="#f8fafc" strokeWidth="1.2" />
        </>
      );
    case 'wolfram-plate':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#3f3f46" stroke="#fbbf24" strokeWidth="1.4" />
          <rect x="7" y="8" width="10" height="8" rx="1" fill="#52525b" />
        </>
      );
    case 'titanium-housing':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#334155" stroke="#cbd5e1" strokeWidth="1.5" />
          <rect x="8" y="8" width="8" height="8" rx="1" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
        </>
      );
    case 'heat-resistant-sheet':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#7c2d12" stroke="#fb923c" strokeWidth="1.4" />
          <path d="M7 9 H17 M7 12 H17 M7 15 H17" stroke="#fed7aa" strokeWidth="1.3" />
        </>
      );
    case 'tube':
      return (
        <>
          <ellipse cx="7" cy="12" rx="3" ry="6" fill="#475569" stroke="#e2e8f0" strokeWidth="1.3" />
          <path d="M7 6 H17 C18.7 6 20 8.7 20 12 C20 15.3 18.7 18 17 18 H7" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.3" />
          <ellipse cx="7" cy="12" rx="1.4" ry="3.2" fill="#0f172a" />
        </>
      );
    case 'rotor':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.5" />
          <path d="M12 5 V19 M5 12 H19" stroke="#cbd5e1" strokeWidth="2.2" />
          <circle cx="12" cy="12" r="2.6" fill="#fde047" />
        </>
      );
    case 'stator':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#94a3b8" strokeWidth="2.6" />
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 2" />
        </>
      );
    case 'inductor':
      return (
        <>
          <rect x="5" y="7" width="14" height="10" rx="3" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.3" />
          <path d="M8 7 V17 M11 7 V17 M14 7 V17 M17 7 V17" stroke="#fbbf24" strokeWidth="1.6" />
        </>
      );
    case 'stabilizer':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
          <ellipse cx="12" cy="12" rx="7.5" ry="3" fill="none" stroke="#22d3ee" strokeWidth="1.3" />
          <circle cx="12" cy="12" r="2.2" fill="#f8fafc" />
        </>
      );
    case 'applicator':
      return (
        <>
          <rect x="4" y="9" width="11" height="6" rx="1.5" fill="#334155" stroke="#7dd3fc" strokeWidth="1.3" />
          <polygon points="15,10 21,12 15,14" fill="#22d3ee" />
        </>
      );
    case 'supermagnet':
      return (
        <>
          <path d="M6 5 V13 C6 16.5 8.7 19 12 19 C15.3 19 18 16.5 18 13 V5" fill="none" stroke="#ef4444" strokeWidth="3.4" strokeLinecap="round" />
          <rect x="4.3" y="4" width="3.4" height="3.2" fill="#e2e8f0" />
          <rect x="16.3" y="4" width="3.4" height="3.2" fill="#38bdf8" />
        </>
      );
    case 'impeller':
      return (
        <>
          <circle cx="12" cy="12" r="7.8" fill="#1e293b" stroke="#fb923c" strokeWidth="1.4" />
          <path d="M12 12 Q14 7 17 7 M12 12 Q17 14 17 17 M12 12 Q10 17 7 17 M12 12 Q7 10 7 7" fill="none" stroke="#fdba74" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2" fill="#f8fafc" />
        </>
      );
    case 'nozzle':
      return (
        <>
          <polygon points="8,4 16,4 19,19 5,19" fill="#475569" stroke="#fb923c" strokeWidth="1.4" />
          <line x1="7" y1="15" x2="17" y2="15" stroke="#f97316" strokeWidth="1.5" />
        </>
      );
    case 'electromagnetic-coil':
      return (
        <>
          <rect x="6" y="4" width="12" height="16" rx="3" fill="#1e1b4b" stroke="#818cf8" strokeWidth="1.4" />
          <path d="M6 8 H18 M6 12 H18 M6 16 H18" stroke="#22d3ee" strokeWidth="1.8" />
        </>
      );
    case 'pump':
      return (
        <>
          <circle cx="12" cy="12" r="6.5" fill="#0f766e" stroke="#5eead4" strokeWidth="1.5" />
          <rect x="3" y="10" width="4" height="4" fill="#94a3b8" />
          <rect x="17" y="10" width="4" height="4" fill="#94a3b8" />
          <polygon points="10.5,9 15,12 10.5,15" fill="#ccfbf1" />
        </>
      );
    case 'nanofibre':
      return (
        <>
          <path d="M4 7 Q12 4 20 7 M4 12 Q12 9 20 12 M4 17 Q12 14 20 17" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M4 9.5 Q12 12.5 20 9.5 M4 14.5 Q12 17.5 20 14.5" fill="none" stroke="#818cf8" strokeWidth="1.3" strokeLinecap="round" />
        </>
      );
    case 'lens':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="rgba(34,211,238,0.22)" stroke="#38bdf8" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="4.5" fill="rgba(186,230,253,0.3)" stroke="#e0f2fe" strokeWidth="1.1" />
          <circle cx="9.5" cy="9.5" r="1.4" fill="#ffffff" />
        </>
      );
    case 'intermediate-building-material':
      return (
        <>
          <rect x="3.5" y="11" width="7.5" height="8" rx="1.2" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.2" />
          <rect x="13" y="11" width="7.5" height="8" rx="1.2" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.2" />
          <rect x="8.2" y="4" width="7.5" height="8" rx="1.2" fill="#2563eb" stroke="#e0f2fe" strokeWidth="1.2" />
        </>
      );
    case 'pistol-ammo':
      return (
        <>
          <rect x="6" y="10" width="4" height="9" rx="0.8" fill="#ca8a04" />
          <path d="M6 10 Q8 5 10 10 Z" fill="#facc15" />
          <rect x="14" y="10" width="4" height="9" rx="0.8" fill="#ca8a04" />
          <path d="M14 10 Q16 5 18 10 Z" fill="#facc15" />
        </>
      );
    case 'standard-ammo':
      return (
        <>
          <rect x="5" y="11" width="3.5" height="9" fill="#d97706" />
          <polygon points="5,11 6.75,4 8.5,11" fill="#fde047" />
          <rect x="10.2" y="11" width="3.5" height="9" fill="#d97706" />
          <polygon points="10.2,11 11.95,4 13.7,11" fill="#fde047" />
          <rect x="15.4" y="11" width="3.5" height="9" fill="#d97706" />
          <polygon points="15.4,11 17.15,4 18.9,11" fill="#fde047" />
        </>
      );
    case 'shotgun-ammo':
      return (
        <>
          <rect x="6" y="5" width="5" height="10" rx="1" fill="#dc2626" stroke="#fca5a5" strokeWidth="1" />
          <rect x="6" y="15" width="5" height="4" fill="#eab308" />
          <rect x="13" y="5" width="5" height="10" rx="1" fill="#dc2626" stroke="#fca5a5" strokeWidth="1" />
          <rect x="13" y="15" width="5" height="4" fill="#eab308" />
        </>
      );
    case 'heavy-ammo':
      return (
        <>
          <rect x="8" y="11" width="8" height="9" rx="1" fill="#9a3412" stroke="#fdba74" strokeWidth="1.2" />
          <polygon points="8,11 12,3 16,11" fill="#f97316" stroke="#fed7aa" strokeWidth="1.2" />
        </>
      );
    case 'generator':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2.5" fill="#1e3a8a" stroke="#38bdf8" strokeWidth="1.5" />
          <polygon points="13,7 8.5,13 12,13 11,17.5 15.5,11.5 12,11.5" fill="#fde047" />
        </>
      );
    case 'electromagnet':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="#1e1b4b" stroke="#22d3ee" strokeWidth="1.5" />
          <path d="M8 8 V13 C8 15.2 9.8 17 12 17 C14.2 17 16 15.2 16 13 V8" fill="none" stroke="#f43f5e" strokeWidth="2.4" />
        </>
      );
    case 'pressure-tank':
      return (
        <>
          <rect x="6" y="5" width="12" height="15" rx="5" fill="#334155" stroke="#22d3ee" strokeWidth="1.5" />
          <rect x="9.5" y="2.5" width="5" height="3" rx="0.8" fill="#94a3b8" />
          <circle cx="12" cy="12.5" r="3" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.2" />
          <line x1="12" y1="12.5" x2="14" y2="11" stroke="#ef4444" strokeWidth="1.3" />
        </>
      );
    case 'resonator':
      return (
        <>
          <polygon points="12,2.5 20,12 12,21.5 4,12" fill="#312e81" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="3.5" fill="#22d3ee" />
          <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
        </>
      );
    case 'condenser':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" fill="#164e63" stroke="#67e8f9" strokeWidth="1.5" />
          <line x1="9" y1="7" x2="9" y2="17" stroke="#e0f2fe" strokeWidth="2.2" />
          <line x1="15" y1="7" x2="15" y2="17" stroke="#e0f2fe" strokeWidth="2.2" />
          <line x1="4" y1="12" x2="9" y2="12" stroke="#22d3ee" strokeWidth="1.6" />
          <line x1="15" y1="12" x2="20" y2="12" stroke="#22d3ee" strokeWidth="1.6" />
        </>
      );
    case 'laser-emitter':
      return (
        <>
          <rect x="3" y="8" width="10" height="8" rx="1.5" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="1.3" />
          <line x1="13" y1="12" x2="21" y2="12" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
          <line x1="13" y1="12" x2="21" y2="12" stroke="#fef08a" strokeWidth="1.1" strokeLinecap="round" />
        </>
      );
    case 'scanner':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4.5" fill="none" stroke="#38bdf8" strokeWidth="1" />
          <path d="M12 12 L18 7" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="1.6" fill="#4ade80" />
        </>
      );
    case 'ion-injector':
      return (
        <>
          <polygon points="4,12 11,5 15,8 21,12 15,16 11,19" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="2.8" fill="#38bdf8" />
        </>
      );
    case 'quartz-ore':
      return (
        <>
          <polygon points="12,2 17,9 15,21 9,21 7,9" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.3" />
          <polygon points="5,13 9,9 10,20 5,19" fill="#bae6fd" stroke="#7dd3fc" strokeWidth="1" />
          <polygon points="19,13 15,9 14,20 19,19" fill="#f0f9ff" stroke="#7dd3fc" strokeWidth="1" />
        </>
      );
    case 'star-tears':
    case 'hydrobulb':
    case 'hydrolite': {
      const fill = itemId === 'star-tears' ? '#38bdf8' : itemId === 'hydrobulb' ? '#0ea5e9' : '#67e8f9';
      const stroke = itemId === 'star-tears' ? '#fef08a' : '#e0f2fe';
      return (
        <>
          <path d="M12 3 C12 3 6 10 6 14.5 C6 18 8.7 20.8 12 20.8 C15.3 20.8 18 18 18 14.5 C18 10 12 3 12 3 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
          <circle cx="10.5" cy="13.5" r="1.6" fill="#ffffff" opacity="0.85" />
        </>
      );
    }
    case 'oxallop':
    case 'sulheart':
    case 'polifruit':
    case 'figler': {
      const fill =
        itemId === 'oxallop' ? '#16a34a' : itemId === 'sulheart' ? '#ea580c' : itemId === 'polifruit' ? '#d946ef' : '#ca8a04';
      const accent =
        itemId === 'oxallop' ? '#86efac' : itemId === 'sulheart' ? '#fde047' : itemId === 'polifruit' ? '#f5d0fe' : '#fef08a';
      return (
        <>
          <circle cx="12" cy="13.5" r="7" fill={fill} stroke={accent} strokeWidth="1.4" />
          <path d="M12 6.5 Q14 3 17 4.5 Q14 7.5 12 6.5 Z" fill="#4ade80" />
          <circle cx="9.8" cy="12" r="1.5" fill={accent} opacity="0.8" />
        </>
      );
    }
    case 'glowcap':
    case 'prism-herb': {
      const cap = itemId === 'glowcap' ? '#22d3ee' : '#a855f7';
      return (
        <>
          <path d="M4 13 C4 7 20 7 20 13 Z" fill={cap} stroke="#e0f2fe" strokeWidth="1.3" />
          <rect x="9.5" y="13" width="5" height="7" rx="1.5" fill="#cbd5e1" />
          <circle cx="9.5" cy="10" r="1.1" fill="#ffffff" />
          <circle cx="14.5" cy="10.5" r="1" fill="#ffffff" />
        </>
      );
    }
    case 'grubbler':
    case 'coralion-egg':
    case 'coralion-meat': {
      const fill = itemId === 'grubbler' ? '#65a30d' : itemId === 'coralion-egg' ? '#f472b6' : '#dc2626';
      const stroke = itemId === 'grubbler' ? '#bef264' : itemId === 'coralion-egg' ? '#fbcfe8' : '#fecaca';
      return (
        <>
          <ellipse cx="12" cy="12.5" rx="7" ry="8" fill={fill} stroke={stroke} strokeWidth="1.4" />
          <path d="M8.5 11 Q12 8.5 15.5 11 M8.5 14.5 Q12 12 15.5 14.5" fill="none" stroke={stroke} strokeWidth="1.2" />
        </>
      );
    }
    case 'titanoferrite-ingot':
    case 'wolfram-steel-ingot': {
      const top = itemId === 'titanoferrite-ingot' ? '#93c5fd' : '#fcd34d';
      const side = itemId === 'titanoferrite-ingot' ? '#1d4ed8' : '#b45309';
      return (
        <>
          <polygon points="4,15 8,7.5 20,7.5 16,15" fill={top} stroke="#f8fafc" strokeWidth="1.2" />
          <polygon points="4,15 16,15 16,19 4,19" fill={side} />
          <polygon points="16,15 20,7.5 20,11.5 16,19" fill="#1e293b" />
        </>
      );
    }
    case 'goethite-lattice':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" fill="#431407" stroke="#fb923c" strokeWidth="1.4" />
          <path d="M4 12 H20 M12 4 V20 M4 4 L20 20 M20 4 L4 20" stroke="#fdba74" strokeWidth="1.2" />
        </>
      );
    case 'elementary-building-material':
    case 'quartz-building-material': {
      const c1 = itemId === 'quartz-building-material' ? '#38bdf8' : '#94a3b8';
      const c2 = itemId === 'quartz-building-material' ? '#e0f2fe' : '#e2e8f0';
      return (
        <>
          <rect x="4" y="12" width="7" height="7" rx="1" fill={c1} stroke={c2} strokeWidth="1.2" />
          <rect x="13" y="12" width="7" height="7" rx="1" fill={c1} stroke={c2} strokeWidth="1.2" />
          <rect x="8.5" y="4" width="7" height="7" rx="1" fill={c2} stroke={c1} strokeWidth="1.2" />
        </>
      );
    }
    case 'biofilament':
    case 'uberfilament': {
      const s1 = itemId === 'uberfilament' ? '#22d3ee' : '#4ade80';
      const s2 = itemId === 'uberfilament' ? '#fde047' : '#2dd4bf';
      return (
        <>
          <path d="M4 8 Q12 3 20 8 M4 12 Q12 7 20 12 M4 16 Q12 11 20 16" fill="none" stroke={s1} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M4 10 Q12 15 20 10 M4 14 Q12 19 20 14" fill="none" stroke={s2} strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    }
    case 'pseudorubber-insulator':
      return (
        <>
          <rect x="5" y="5" width="14" height="14" rx="4" fill="#334155" stroke="#a855f7" strokeWidth="1.6" />
          <rect x="8.5" y="8.5" width="7" height="7" rx="2" fill="#1e293b" stroke="#e9d5ff" strokeWidth="1.2" />
        </>
      );
    case 'reinforced-frame':
    case 'scaffolding':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="1.5" fill="none" stroke={itemId === 'reinforced-frame' ? '#38bdf8' : '#cbd5e1'} strokeWidth="2.2" />
          <path d="M4 4 L20 20 M20 4 L4 20" stroke={itemId === 'reinforced-frame' ? '#7dd3fc' : '#94a3b8'} strokeWidth="1.4" />
        </>
      );
    case 'heat-shield':
      return (
        <>
          <path d="M12 3 L20 6.5 V12.5 C20 17 16.5 19.8 12 21.5 C7.5 19.8 4 17 4 12.5 V6.5 Z" fill="#9a3412" stroke="#fdba74" strokeWidth="1.5" />
          <path d="M12 7 V17 M8 11 H16" stroke="#fde047" strokeWidth="1.5" />
        </>
      );
    case 'superconductor':
      return (
        <>
          <circle cx="12" cy="12" r="8" fill="#1e1b4b" stroke="#22d3ee" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4.5" fill="none" stroke="#a78bfa" strokeWidth="2" />
          <circle cx="12" cy="12" r="1.8" fill="#fef08a" />
        </>
      );
    case 'arc-reactor':
    case 'antimatter-generator': {
      const ring = itemId === 'antimatter-generator' ? '#e879f9' : '#22d3ee';
      const core = itemId === 'antimatter-generator' ? '#fef08a' : '#e0f2fe';
      return (
        <>
          <polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill="#0f172a" stroke={ring} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="5" fill="none" stroke={ring} strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="2.6" fill={core} />
        </>
      );
    }
    case 'aqua-bar':
    case 'calorie-bar':
    case 'nutri-bar':
    case 'polisnack':
    case 'star-bites':
    case 'sulbon': {
      const fill = itemId.startsWith('aqua') ? '#0284c7' : itemId.startsWith('calorie') || itemId === 'polisnack' ? '#d97706' : itemId === 'star-bites' ? '#0ea5e9' : itemId === 'sulbon' ? '#ea580c' : '#15803d';
      const stroke = itemId.startsWith('aqua') ? '#7dd3fc' : itemId.startsWith('calorie') || itemId === 'polisnack' ? '#fde68a' : '#bbf7d0';
      return (
        <>
          <rect x="4" y="7" width="16" height="10" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.4" />
          <line x1="9" y1="7" x2="9" y2="17" stroke={stroke} strokeWidth="1.1" />
          <line x1="15" y1="7" x2="15" y2="17" stroke={stroke} strokeWidth="1.1" />
        </>
      );
    }
    case 'aqua-fluid':
    case 'calorie-fluid':
    case 'nutri-fluid':
    case 'antidote-fluid': {
      const fill = itemId.startsWith('aqua') ? '#0284c7' : itemId.startsWith('calorie') ? '#d97706' : itemId.startsWith('antidote') ? '#0d9488' : '#16a34a';
      const stroke = '#e2e8f0';
      return (
        <>
          <rect x="7" y="6" width="10" height="14" rx="3" fill={fill} stroke={stroke} strokeWidth="1.3" />
          <rect x="9.5" y="3" width="5" height="3" rx="0.8" fill="#cbd5e1" />
          <line x1="9" y1="12" x2="15" y2="12" stroke="#ffffff" strokeWidth="1.3" opacity="0.8" />
        </>
      );
    }
    case 'aqua-gel':
    case 'calorie-gel':
    case 'nutri-gel':
    case 'antidote-gel': {
      const fill = itemId.startsWith('aqua') ? '#38bdf8' : itemId.startsWith('calorie') ? '#f59e0b' : itemId.startsWith('antidote') ? '#2dd4bf' : '#4ade80';
      return (
        <>
          <path d="M7 5 H17 L19 18 C19 19.5 17.5 20.5 16 20.5 H8 C6.5 20.5 5 19.5 5 18 Z" fill={fill} stroke="#f8fafc" strokeWidth="1.3" />
          <circle cx="12" cy="13.5" r="2.5" fill="#0f172a" opacity="0.35" />
        </>
      );
    }
    case 'aqua-chew':
    case 'calorie-chew':
    case 'nutri-chew':
    case 'energy-boost-chew': {
      const fill = itemId.startsWith('aqua') ? '#0ea5e9' : itemId.startsWith('calorie') ? '#f59e0b' : itemId.startsWith('energy') ? '#eab308' : '#22c55e';
      return (
        <>
          <rect x="5" y="6" width="14" height="12" rx="5" fill={fill} stroke="#f8fafc" strokeWidth="1.3" />
          <circle cx="9.5" cy="12" r="1.4" fill="#ffffff" />
          <circle cx="14.5" cy="12" r="1.4" fill="#ffffff" />
        </>
      );
    }
    case 'aqua-block-capsules':
    case 'calorie-block-capsules':
    case 'nutri-block-capsules':
    case 'clear-capsules':
    case 'energy-boost-capsules':
    case 'regen-capsules': {
      const c1 = itemId.startsWith('aqua') ? '#38bdf8' : itemId.startsWith('calorie') ? '#f59e0b' : itemId.startsWith('nutri') ? '#22c55e' : itemId.startsWith('energy') ? '#eab308' : itemId === 'regen-capsules' ? '#f43f5e' : '#e2e8f0';
      return (
        <>
          <rect x="6" y="4" width="12" height="16" rx="6" fill={c1} stroke="#f8fafc" strokeWidth="1.4" />
          <path d="M6 12 H18 V14 C18 17.3 15.3 20 12 20 C8.7 20 6 17.3 6 14 Z" fill="#1e293b" opacity="0.55" />
        </>
      );
    }
    case 'aqua-stim-shards':
    case 'calorie-stim-shards':
    case 'nutri-stim-shards':
    case 'energy-stim-shards':
    case 'health-shards':
    case 'antidote-shards': {
      const fill = itemId.startsWith('aqua') ? '#38bdf8' : itemId.startsWith('calorie') ? '#fb923c' : itemId.startsWith('nutri') ? '#4ade80' : itemId.startsWith('energy') ? '#fde047' : itemId === 'health-shards' ? '#f43f5e' : '#2dd4bf';
      return (
        <>
          <polygon points="12,2.5 16.5,11 12,21.5 7.5,11" fill={fill} stroke="#f8fafc" strokeWidth="1.2" />
          <polygon points="5,12 8,8 9,18 5,17" fill={fill} opacity="0.7" />
          <polygon points="19,12 16,8 15,18 19,17" fill={fill} opacity="0.7" />
        </>
      );
    }
    case 'corrosion-res-plasm':
    case 'drain-res-plasm':
    case 'infection-res-plasm':
    case 'termo-res-plasm':
    case 'anti-radiation-covers': {
      const fill = itemId.startsWith('corrosion') ? '#84cc16' : itemId.startsWith('drain') ? '#a855f7' : itemId.startsWith('infection') ? '#10b981' : itemId.startsWith('termo') ? '#f97316' : '#facc15';
      return (
        <>
          <path d="M12 3 L19 6.5 V12.5 C19 16.8 16 19.6 12 21 C8 19.6 5 16.8 5 12.5 V6.5 Z" fill="#1e293b" stroke={fill} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.5" fill={fill} />
        </>
      );
    }
    case 'launcher-ammo':
    case 'frag-grenade':
    case 'incendiary-grenade': {
      const fill = itemId === 'incendiary-grenade' ? '#ea580c' : itemId === 'frag-grenade' ? '#15803d' : '#b91c1c';
      return (
        <>
          <circle cx="12" cy="13.5" r="6.5" fill={fill} stroke="#fde68a" strokeWidth="1.4" />
          <rect x="10" y="4" width="4" height="3.5" rx="0.8" fill="#cbd5e1" />
          <path d="M14 5 H17" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    }
    case 'mar-9-phantom':
    case 'm175-grim':
    case 'slams-12':
    case 'grenade-launcher': {
      const accent = itemId === 'grenade-launcher' ? '#f97316' : itemId === 'slams-12' ? '#ef4444' : '#38bdf8';
      return (
        <>
          <rect x="3" y="9" width="16" height="5" rx="1.2" fill="#334155" stroke={accent} strokeWidth="1.3" />
          <rect x="6" y="14" width="3.5" height="5" rx="0.8" fill="#475569" />
          <rect x="12" y="14" width="2.5" height="4" rx="0.6" fill={accent} />
          <line x1="19" y1="11.5" x2="22" y2="11.5" stroke="#e2e8f0" strokeWidth="2" />
        </>
      );
    }
    case 'lem-module':
    case 'data-points':
    case 'war-bonds': {
      const accent = itemId === 'lem-module' ? '#22d3ee' : itemId === 'data-points' ? '#a78bfa' : '#facc15';
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2.5" fill="#1e293b" stroke={accent} strokeWidth="1.5" />
          <circle cx="12" cy="12" r="3" fill={accent} />
          <path d="M6.5 8 H8.5 M15.5 16 H17.5" stroke="#f8fafc" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );
    }
    default: {
      const fallbackColor =
        category === 'raw'
          ? '#f59e0b'
          : category === 'fluid'
          ? '#a855f7'
          : category === 'refined'
          ? '#f97316'
          : category === 'component'
          ? '#3b82f6'
          : '#22d3ee';
      return (
        <>
          <polygon
            points="12,3 20,8 20,16 12,21 4,16 4,8"
            fill="#1e293b"
            stroke={fallbackColor}
            strokeWidth="1.6"
          />
          <circle cx="12" cy="12" r="3" fill={fallbackColor} />
        </>
      );
    }
  }
}

/**
 * Renders the inner 24x24 vector glyph for a StarRupture workstation / building.
 */
function renderBuildingPaths(
  buildingId: string,
  category?: BuildingCategory
): React.ReactNode {
  switch (buildingId) {
    case 'ore-excavator':
      return (
        <>
          <rect x="4" y="4" width="16" height="6" rx="1.5" fill="#d97706" stroke="#fde68a" strokeWidth="1.2" />
          <polygon points="8,10 16,10 12,21" fill="#94a3b8" stroke="#f8fafc" strokeWidth="1.2" />
          <line x1="9.5" y1="14" x2="14.5" y2="14" stroke="#0f172a" strokeWidth="1.3" />
        </>
      );
    case 'helium-extractor':
      return (
        <>
          <rect x="6" y="4" width="12" height="12" rx="3" fill="#7e22ce" stroke="#e9d5ff" strokeWidth="1.2" />
          <path d="M9 16 V20 M15 16 V20 M6 20 H18" stroke="#c084fc" strokeWidth="1.6" />
          <circle cx="12" cy="10" r="2.8" fill="#f0abfc" />
        </>
      );
    case 'sulfur-extractor':
      return (
        <>
          <rect x="5" y="6" width="14" height="10" rx="2" fill="#a16207" stroke="#fef08a" strokeWidth="1.2" />
          <polygon points="12,3 15,7 9,7" fill="#fde047" />
          <path d="M8 16 V20 M16 16 V20" stroke="#facc15" strokeWidth="1.8" />
        </>
      );
    case 'oil-extractor':
      return (
        <>
          <path d="M5 19 L9 6 H15 L19 19 Z" fill="#334155" stroke="#cbd5e1" strokeWidth="1.3" />
          <path d="M12 8 C12 8 9.5 11.5 9.5 13.5 C9.5 15 10.6 16 12 16 C13.4 16 14.5 15 14.5 13.5 C14.5 11.5 12 8 12 8 Z" fill="#38bdf8" />
        </>
      );
    case 'laser-drill':
      return (
        <>
          <rect x="6" y="3" width="12" height="7" rx="1.5" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.2" />
          <line x1="12" y1="10" x2="12" y2="21" stroke="#ef4444" strokeWidth="2.8" />
          <line x1="12" y1="10" x2="12" y2="21" stroke="#fef08a" strokeWidth="1" />
        </>
      );
    case 'sonic-drill':
      return (
        <>
          <rect x="7" y="3" width="10" height="7" rx="2" fill="#0e7490" stroke="#a5f3fc" strokeWidth="1.2" />
          <path d="M7 13 Q12 16 17 13 M5.5 17 Q12 20.5 18.5 17" fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'smelter':
      return (
        <>
          <path d="M5 7 H19 L17 19 H7 Z" fill="#9a3412" stroke="#fdba74" strokeWidth="1.3" />
          <path d="M12 10 C13.8 12.2 14.5 13.8 14.5 15 C14.5 16.5 13.4 17.5 12 17.5 C10.6 17.5 9.5 16.5 9.5 15 C9.5 13.8 10.2 12.2 12 10 Z" fill="#fde047" />
          <rect x="8" y="3" width="3" height="4" fill="#cbd5e1" />
        </>
      );
    case 'furnace':
      return (
        <>
          <rect x="4" y="5" width="16" height="15" rx="2" fill="#c2410c" stroke="#fed7aa" strokeWidth="1.3" />
          <path d="M8 20 V13 C8 10.8 16 10.8 16 13 V20 Z" fill="#fef08a" stroke="#f97316" strokeWidth="1.2" />
        </>
      );
    case 'pyro-forge':
      return (
        <>
          <polygon points="4,19 7,6 17,6 20,19" fill="#991b1b" stroke="#fb923c" strokeWidth="1.4" />
          <polygon points="12,8 15.5,14 12,18 8.5,14" fill="#fde047" />
          <rect x="8" y="3" width="8" height="3" rx="1" fill="#f97316" />
        </>
      );
    case 'refinery':
      return (
        <>
          <rect x="5" y="4" width="5" height="16" rx="1.5" fill="#9a3412" stroke="#fdba74" strokeWidth="1.2" />
          <rect x="13" y="8" width="6" height="12" rx="1.5" fill="#7c2d12" stroke="#fb923c" strokeWidth="1.2" />
          <path d="M10 9 H13 M10 14 H13" stroke="#e2e8f0" strokeWidth="1.5" />
        </>
      );
    case 'compounder':
      return (
        <>
          <circle cx="8.5" cy="13" r="4.5" fill="#0f766e" stroke="#5eead4" strokeWidth="1.3" />
          <circle cx="15.5" cy="13" r="4.5" fill="#115e59" stroke="#2dd4bf" strokeWidth="1.3" />
          <path d="M8.5 8.5 V5 H15.5 V8.5" fill="none" stroke="#99f6e4" strokeWidth="1.4" />
        </>
      );
    case 'chemical-generator':
      return (
        <>
          <rect x="5" y="6" width="14" height="14" rx="2.5" fill="#065f46" stroke="#6ee7b7" strokeWidth="1.3" />
          <path d="M10 10 H14 L15.5 16.5 H8.5 Z" fill="#34d399" />
          <rect x="10" y="3" width="4" height="3" fill="#a7f3d0" />
        </>
      );
    case 'fabricator':
      return (
        <>
          <rect x="4" y="6" width="16" height="14" rx="2" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.3" />
          <path d="M8 15 L11 10 L15 13 L17 9" fill="none" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17" cy="9" r="1.4" fill="#ffffff" />
        </>
      );
    case 'assembler':
      return (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" fill="#4338ca" stroke="#a5b4fc" strokeWidth="1.3" />
          <circle cx="9.5" cy="12" r="2.8" fill="none" stroke="#e0e7ff" strokeWidth="1.6" />
          <circle cx="15" cy="12" r="2.2" fill="none" stroke="#38bdf8" strokeWidth="1.6" />
        </>
      );
    case 'mega-press':
      return (
        <>
          <rect x="4" y="4" width="16" height="4.5" rx="1" fill="#7c3aed" stroke="#ddd6fe" strokeWidth="1.2" />
          <rect x="9" y="8.5" width="6" height="5" fill="#c4b5fd" />
          <rect x="4" y="15.5" width="16" height="4.5" rx="1" fill="#5b21b6" stroke="#c4b5fd" strokeWidth="1.2" />
        </>
      );
    case 'facturer':
      return (
        <>
          <rect x="3.5" y="5" width="17" height="15" rx="2" fill="#3730a3" stroke="#818cf8" strokeWidth="1.4" />
          <rect x="6.5" y="8" width="4.5" height="4.5" rx="0.8" fill="#22d3ee" />
          <rect x="13" y="8" width="4.5" height="4.5" rx="0.8" fill="#38bdf8" />
          <rect x="6.5" y="14" width="11" height="3" rx="0.8" fill="#c7d2fe" />
        </>
      );
    case 'basic-item-printer':
      return (
        <>
          <rect x="5" y="4" width="14" height="16" rx="2" fill="#0369a1" stroke="#7dd3fc" strokeWidth="1.3" />
          <line x1="7" y1="9" x2="17" y2="9" stroke="#e0f2fe" strokeWidth="1.6" />
          <polygon points="12,9 14,13 10,13" fill="#fde047" />
          <rect x="8.5" y="15" width="7" height="2.5" fill="#38bdf8" />
        </>
      );
    case 'equipment-upgrade-station':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.3" />
          <polygon points="12,7.5 16.5,12.5 13.8,12.5 13.8,16.5 10.2,16.5 10.2,12.5 7.5,12.5" fill="#22d3ee" />
        </>
      );
    case 'food-station':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2.5" fill="#065f46" stroke="#6ee7b7" strokeWidth="1.3" />
          <circle cx="12" cy="12" r="4" fill="#10b981" stroke="#d1fae5" strokeWidth="1.2" />
          <path d="M12 9.5 V14.5 M9.5 12 H14.5" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    case 'solar-generator':
      return (
        <>
          <polygon points="3,17 7,6 21,6 17,17" fill="#1e3a8a" stroke="#facc15" strokeWidth="1.4" />
          <path d="M10 6 L7 17 M15 6 L12 17 M5.5 11.5 H18.5" stroke="#93c5fd" strokeWidth="1.1" />
        </>
      );
    case 'wind-turbine':
      return (
        <>
          <line x1="12" y1="11" x2="12" y2="21" stroke="#cbd5e1" strokeWidth="2" />
          <path d="M12 11 L12 3.5 M12 11 L18.5 14.5 M12 11 L5.5 14.5" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="11" r="2" fill="#f8fafc" />
        </>
      );
    case 'thermal-power-generator':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#9a3412" stroke="#fdba74" strokeWidth="1.3" />
          <polygon points="13,7 8.5,13 12,13 11,17.5 15.5,11.5 12,11.5" fill="#fde047" />
        </>
      );
    case 'base-core-amplifier':
      return (
        <>
          <polygon points="12,3 20,12 12,21 4,12" fill="#155e75" stroke="#67e8f9" strokeWidth="1.5" />
          <path d="M12 7 V17 M7 12 H17" stroke="#cffafe" strokeWidth="1.6" />
        </>
      );
    case 'storage-depot':
      return (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="1.3" />
          <line x1="4" y1="10" x2="20" y2="10" stroke="#94a3b8" strokeWidth="1.4" />
          <rect x="9.5" y="12.5" width="5" height="3" rx="0.8" fill="#e2e8f0" />
        </>
      );
    case 'orbital-cargo-launcher':
      return (
        <>
          <path d="M12 3 C15 6 16 10 16 15 H8 C8 10 9 6 12 3 Z" fill="#be185d" stroke="#fbcfe8" strokeWidth="1.3" />
          <polygon points="8,13 5,18 8,17" fill="#f472b6" />
          <polygon points="16,13 19,18 16,17" fill="#f472b6" />
          <circle cx="12" cy="10" r="1.8" fill="#fef08a" />
        </>
      );
    case 'rail-modulator':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="#164e63" stroke="#22d3ee" strokeWidth="1.5" />
          <path d="M6 12 H18 M12 6 V18" stroke="#67e8f9" strokeWidth="1.8" />
        </>
      );
    case 'rail-connector-4way':
      return (
        <>
          <rect x="5" y="5" width="14" height="14" rx="2.5" fill="#075985" stroke="#38bdf8" strokeWidth="1.4" />
          <path d="M12 5 V19 M5 12 H19" stroke="#bae6fd" strokeWidth="2" />
        </>
      );
    case 'rail-connector-circle':
      return (
        <>
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="#22d3ee" strokeWidth="2.4" />
          <circle cx="12" cy="12" r="2.8" fill="#67e8f9" />
        </>
      );
    case 'defense-turret':
      return (
        <>
          <circle cx="12" cy="14" r="6" fill="#881337" stroke="#fda4af" strokeWidth="1.4" />
          <line x1="12" y1="14" x2="18.5" y2="6.5" stroke="#f43f5e" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="12" cy="14" r="2" fill="#ffe4e6" />
        </>
      );
    case 'foundation-platform':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="1.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.3" />
          <path d="M4 12 H20 M12 4 V20" stroke="#64748b" strokeWidth="1.2" />
        </>
      );
    case 'base-core':
      return (
        <>
          <polygon points="12,2.5 21,12 12,21.5 3,12" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.8" />
          <polygon points="12,7 16.5,12 12,17 7.5,12" fill="#22d3ee" opacity="0.85" />
        </>
      );
    default: {
      const color =
        category === 'extraction'
          ? '#d97706'
          : category === 'refining'
          ? '#f97316'
          : category === 'manufacturing'
          ? '#3b82f6'
          : category === 'power'
          ? '#facc15'
          : '#22d3ee';
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" fill="#1e293b" stroke={color} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.5" fill={color} />
        </>
      );
    }
  }
}

interface ItemIconProps {
  itemId: string;
  category?: ItemCategory;
  size?: number;
  className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = ({
  itemId,
  category,
  size = 18,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={className}
    aria-hidden="true"
    style={{ flexShrink: 0, display: 'inline-block' }}
  >
    {renderItemPaths(itemId, category)}
  </svg>
);

interface SvgGlyphProps {
  x: number;
  y: number;
  size: number;
}

export const ItemIconGlyph: React.FC<
  SvgGlyphProps & { itemId: string; category?: ItemCategory }
> = ({ itemId, category, x, y, size }) => (
  <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
    {renderItemPaths(itemId, category)}
  </svg>
);

interface BuildingIconProps {
  buildingId: string;
  category?: BuildingCategory;
  size?: number;
  className?: string;
}

export const BuildingIcon: React.FC<BuildingIconProps> = ({
  buildingId,
  category,
  size = 18,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={className}
    aria-hidden="true"
    style={{ flexShrink: 0, display: 'inline-block' }}
  >
    {renderBuildingPaths(buildingId, category)}
  </svg>
);

export const BuildingIconGlyph: React.FC<
  SvgGlyphProps & { buildingId: string; category?: BuildingCategory }
> = ({ buildingId, category, x, y, size }) => (
  <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
    {renderBuildingPaths(buildingId, category)}
  </svg>
);
