/* ═══════════════════════════════════════════════════════════════════
   countriesListing.js — the home page countries section
   ───────────────────────────────────────────────────────────────────
   COUNTRY_PLATES: the home page photo plates. A plate shows its photo
   as soon as /images/countries/<slug>-plate-600.webp (and -1200.webp)
   exist; otherwise it shows the crimson plate with the country code.
   Plates with photos are listed first, so each country we design
   artwork for moves up automatically. To add a country, add a row here
   and drop its plate images in public/images/countries/.
   ALL_COUNTRIES: every /online-school/<slug> hub, for the searchable
   list. Every slug must be a hub that seo-static.mjs writes.
   Used by components/CountriesSection.jsx and scripts/seo-static.mjs.
═══════════════════════════════════════════════════════════════════ */

export const COUNTRY_PLATES = [
  { slug: 'nigeria', name: 'Nigeria', region: 'West Africa', cities: 'Lagos, Abuja, Port Harcourt', code: 'NG' },
  { slug: 'kenya', name: 'Kenya', region: 'East Africa', cities: 'Nairobi, Mombasa', code: 'KE' },
  { slug: 'uae', name: 'UAE', region: 'Gulf', cities: 'Dubai, Abu Dhabi, Sharjah', code: 'AE' },
  { slug: 'saudi-arabia', name: 'Saudi Arabia', region: 'Gulf', cities: 'Riyadh, Jeddah', code: 'SA' },
  { slug: 'united-kingdom', name: 'United Kingdom', region: 'Europe', cities: 'London, Manchester, Birmingham', code: 'GB' },
  { slug: 'usa', name: 'United States', region: 'North America', cities: 'Houston, Los Angeles, Miami', code: 'US' },
  { slug: 'canada', name: 'Canada', region: 'North America', cities: 'Toronto, Vancouver, Calgary', code: 'CA' },
  { slug: 'australia', name: 'Australia', region: 'Oceania', cities: 'Sydney, Melbourne, Brisbane', code: 'AU' },
  { slug: 'india', name: 'India', region: 'South Asia', cities: 'Mumbai, Delhi NCR, Bangalore', code: 'IN' },
  { slug: 'pakistan', name: 'Pakistan', region: 'South Asia', cities: 'Karachi, Lahore, Islamabad', code: 'PK' },
  { slug: 'morocco', name: 'Morocco', region: 'North Africa', cities: 'Casablanca, Rabat, Marrakech', code: 'MA' },
  { slug: 'tanzania', name: 'Tanzania', region: 'East Africa', cities: 'Dar es Salaam, Arusha, Dodoma', code: 'TZ' },
  { slug: 'belgium', name: 'Belgium', region: 'Europe', cities: 'Brussels, Antwerp, Ghent', code: 'BE' },
  { slug: 'bolivia', name: 'Bolivia', region: 'South America', cities: 'La Paz, Santa Cruz, Cochabamba', code: 'BO' },
  { slug: 'bosnia-and-herzegovina', name: 'Bosnia and Herzegovina', region: 'Europe', cities: 'Sarajevo, Banja Luka, Mostar', code: 'BA' },
  { slug: 'botswana', name: 'Botswana', region: 'Southern Africa', cities: 'Gaborone, Francistown, Maun', code: 'BW' },
  { slug: 'brazil', name: 'Brazil', region: 'South America', cities: 'São Paulo, Rio de Janeiro, Brasília', code: 'BR' },
  { slug: 'bulgaria', name: 'Bulgaria', region: 'Europe', cities: 'Sofia, Plovdiv, Varna', code: 'BG' },
  { slug: 'chile', name: 'Chile', region: 'South America', cities: 'Santiago, Valparaíso, Concepción', code: 'CL' },
  { slug: 'china', name: 'China', region: 'East Asia', cities: 'Hong Kong, Shanghai, Beijing', code: 'CN' },
  { slug: 'colombia', name: 'Colombia', region: 'South America', cities: 'Bogotá, Medellín, Cali', code: 'CO' },
  { slug: 'costa-rica', name: 'Costa Rica', region: 'Central America', cities: 'San José, Heredia, Guanacaste', code: 'CR' },
  { slug: 'croatia', name: 'Croatia', region: 'Europe', cities: 'Zagreb, Split, Dubrovnik', code: 'HR' },
  { slug: 'cyprus', name: 'Cyprus', region: 'Mediterranean', cities: 'Nicosia, Limassol, Paphos', code: 'CY' },
  { slug: 'czech-republic', name: 'Czech Republic', region: 'Europe', cities: 'Prague, Brno, Ostrava', code: 'CZ' },
  { slug: 'dominican-republic', name: 'Dominican Republic', region: 'Caribbean', cities: 'Santo Domingo, Punta Cana', code: 'DO' },
  { slug: 'denmark', name: 'Denmark', region: 'Europe', cities: 'Copenhagen, Aarhus, Odense', code: 'DK' },
  { slug: 'drc', name: 'DR Congo', region: 'Central Africa', cities: 'Kinshasa, Lubumbashi, Goma', code: 'CD' },
  { slug: 'ecuador', name: 'Ecuador', region: 'South America', cities: 'Quito, Guayaquil, Cuenca', code: 'EC' },
  { slug: 'egypt', name: 'Egypt', region: 'North Africa', cities: 'Cairo, Alexandria', code: 'EG' },
  { slug: 'ethiopia', name: 'Ethiopia', region: 'East Africa', cities: 'Addis Ababa, Hawassa', code: 'ET' },
  { slug: 'finland', name: 'Finland', region: 'Europe', cities: 'Helsinki, Espoo, Tampere', code: 'FI' },
  { slug: 'france', name: 'France', region: 'Europe', cities: 'Paris, Lyon, Toulouse', code: 'FR' },
  { slug: 'georgia', name: 'Georgia', region: 'Caucasus', cities: 'Tbilisi, Batumi, Kutaisi', code: 'GE' },
  { slug: 'germany', name: 'Germany', region: 'Europe', cities: 'Berlin, Munich, Frankfurt', code: 'DE' },
  { slug: 'ghana', name: 'Ghana', region: 'West Africa', cities: 'Accra, Kumasi, Takoradi', code: 'GH' },
  { slug: 'greece', name: 'Greece', region: 'Europe', cities: 'Athens, Thessaloniki', code: 'GR' },
  { slug: 'albania', name: 'Albania', region: 'Europe', cities: 'Tirana, Durrës, Vlorë', code: 'AL' },
  { slug: 'algeria', name: 'Algeria', region: 'North Africa', cities: 'Algiers, Oran, Hassi Messaoud', code: 'DZ' },
  { slug: 'angola', name: 'Angola', region: 'Southern Africa', cities: 'Luanda, Lobito, Benguela', code: 'AO' },
  { slug: 'argentina', name: 'Argentina', region: 'South America', cities: 'Buenos Aires, Córdoba, Rosario', code: 'AR' },
  { slug: 'austria', name: 'Austria', region: 'Europe', cities: 'Vienna, Salzburg, Graz', code: 'AT' },
  { slug: 'bangladesh', name: 'Bangladesh', region: 'South Asia', cities: 'Dhaka, Chattogram, Sylhet', code: 'BD' },
  { slug: 'azerbaijan', name: 'Azerbaijan', region: 'Caucasus', cities: 'Baku, Ganja, Sumgait', code: 'AZ' },
  { slug: 'oman', name: 'Oman', region: 'Gulf', cities: 'Muscat', code: 'OM' },
  { slug: 'qatar', name: 'Qatar', region: 'Gulf', cities: 'Doha', code: 'QA' },
  { slug: 'kuwait', name: 'Kuwait', region: 'Gulf', cities: 'Kuwait City', code: 'KW' },
  { slug: 'bahrain', name: 'Bahrain', region: 'Gulf', cities: 'Manama, Saar', code: 'BH' },
]

// [name, slug?] — slug defaults to the lower-case, hyphenated name
const LIST = [['Albania'], ['Algeria'], ['Angola'], ['Argentina'], ['Australia'], ['Austria'], ['Azerbaijan'], ['Bahrain'], ['Bangladesh'], ['Belgium'],
  ['Bolivia'], ['Bosnia and Herzegovina'], ['Botswana'], ['Brazil'], ['Bulgaria'], ['Canada'], ['Chile'], ['China'], ['Colombia'], ['Costa Rica'],
  ['Croatia'], ['Cyprus'], ['Czech Republic'], ['Denmark'], ['Dominican Republic'], ['DR Congo', 'drc'], ['Ecuador'], ['Egypt'], ['Ethiopia'], ['Finland'],
  ['France'], ['Georgia'], ['Germany'], ['Ghana'], ['Greece'], ['Guatemala'], ['Hungary'], ['India'], ['Indonesia'], ['Iraq'],
  ['Iran'], ['Ireland'], ['Israel'], ['Italy'], ['Japan'], ['Jordan'], ['Kenya'], ['Kosovo'], ['Kuwait'], ['Lebanon'], ['Luxembourg'],
  ['Malaysia'], ['Maldives'], ['Mauritius'], ['Mexico'], ['Montenegro'], ['Morocco'], ['Myanmar'], ['Namibia'], ['Nepal'], ['Netherlands'],
  ['New Zealand'], ['Nigeria'], ['North Macedonia'], ['Norway'], ['Oman'], ['Pakistan'], ['Panama'], ['Paraguay'], ['Peru'], ['Poland'],
  ['Portugal'], ['Puerto Rico'], ['Qatar'], ['Romania'], ['Russia'], ['Rwanda'], ['Saudi Arabia'], ['Serbia'], ['Seychelles'], ['Singapore'], ['Slovakia'], ['Slovenia'],
  ['Somalia'], ['South Africa'], ['South Korea'], ['Spain'], ['Sweden'], ['Switzerland'], ['Taiwan'], ['Tanzania'], ['Thailand'], ['Tunisia'],
  ['Türkiye', 'turkey'], ['UAE', 'uae'], ['Uganda'], ['Ukraine'], ['United Kingdom'], ['United States', 'usa'], ['Uruguay'], ['Venezuela'], ['Vietnam'], ['Zambia'],
  ['Zimbabwe']]

export const ALL_COUNTRIES = LIST.map(([name, slug]) => ({ name, slug: slug || name.toLowerCase().replace(/ /g, '-') }))
