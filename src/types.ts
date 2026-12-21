export interface LatLng {
  lat: number;
  lng: number;
}

export type CategoryKey = "mobilite" | "energie" | "nature" | "risques" | "batiments" | "amenagement" | "economie" | "social" | "services";

export type SourceKey = "fondsvert" | "ademe" | "marches" | "annonces" | "subventions" | "collectivites" | "culture" | "relance" | "agences" | "associations" | "europe" | "dotations";

export type Precision = "exact" | "commune" | "cited" | "buyer";

export interface Funding {
  id: string;
  source: SourceKey;
  category: CategoryKey;
  title: string;
  summary?: string;
  amount: number;
  amountUnknown?: boolean;
  totalCost?: number;
  year: number | null;
  endYear?: number;
  date?: string;
  operating?: boolean;
  beneficiary: string;
  contractor?: string;
  scheme?: string;
  communeCode?: string;
  place: string;
  position: LatLng;
  precision: Precision;
  url?: string;
  alsoIn?: SourceKey[];
}

export interface Commune {
  code: string;
  nom: string;
  siren?: string;
  epci?: string;
  region?: string;
  population?: number;
  postcodes?: string[];
  position: LatLng;
}
