/**
 * Optional property documents collected in every document upload link (no URL flag).
 * The valuation report is not here: it comes from the bank's panel valuer and the
 * backend defaults it on every document update.
 *
 * `field` is the update key the CRM proxy maps to a DMS file-ID field. The proxy
 * ignores keys it does not know yet, so files still attach to the lead until the
 * matching CRM fields are created and mapped.
 */
export const PROPERTY_DOCS = [
  {
    category: 'PROPERTY_SPA',
    label: 'Sale & Purchase Agreement (SPA)',
    hint: 'Signed and stamped SPA, or the booking form / letter of offer if the SPA is not signed yet',
    prefix: 'PropertySPA',
    field: 'propertySpaFileId',
    re: /(sale (and|&) purchase|\bspa\b|perjanjian jual beli|booking form|letter of offer)/i,
  },
  {
    category: 'PROPERTY_TITLE',
    label: 'Title / land search',
    hint: 'Copy of the individual or strata title (geran), or a recent official land search',
    prefix: 'PropertyTitle',
    field: 'propertyTitleFileId',
    re: /(geran|strata title|individual title|land search|carian rasmi|hakmilik|title deed)/i,
  },
  {
    category: 'PROPERTY_TAX',
    label: 'Quit rent & assessment receipts',
    hint: 'Latest cukai tanah (quit rent) and cukai pintu (assessment) receipts',
    prefix: 'PropertyTax',
    field: 'propertyTaxFileId',
    re: /(quit rent|cukai tanah|cukai pintu|assessment (tax|bill|receipt)|cukai taksiran)/i,
  },
  {
    category: 'PROPERTY_CCC',
    label: 'CCC / building approval',
    hint: 'Certificate of Completion & Compliance, or approved building plan for under-construction property',
    prefix: 'PropertyCCC',
    field: 'propertyCccFileId',
    re: /(\bccc\b|certificate of completion|\bcf\b certificate|building plan|pelan bangunan|sijil perakuan siap)/i,
  },
  {
    category: 'PROPERTY_TENANCY',
    label: 'Tenancy agreement',
    hint: 'If the property is or will be rented out',
    prefix: 'PropertyTenancy',
    field: 'propertyTenancyFileId',
    re: /(tenancy agreement|lease agreement|perjanjian sewa|rental agreement)/i,
  },
  {
    category: 'PROPERTY_REDEMPTION',
    label: 'Redemption statement',
    hint: 'For refinancing: the existing lender’s redemption statement and latest loan statement',
    prefix: 'PropertyRedemption',
    field: 'propertyRedemptionFileId',
    re: /(redemption (statement|letter|sum)|penyata penebusan|settlement letter)/i,
  },
] as const;

export type PropertyCategory = (typeof PROPERTY_DOCS)[number]['category'];
