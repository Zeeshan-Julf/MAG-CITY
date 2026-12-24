export interface BrochurePage {
  number: number;
  src: string;
  width: number;
  height: number;
  alt: string;
  id?: string;
}

export const WHATSAPP_NUMBER = '971522989241';
export const PHONE_LINK = 'tel:+971556401662';
export const WHATSAPP_PREFILLED_MESSAGE =
  "Hi, I'm interested in this studio in MAG City, Meydan. May I know if it's still available?";

export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  WHATSAPP_PREFILLED_MESSAGE
)}`;

export const COST_BREAKDOWN_ID = 'cost-breakdown';

export const BROCHURE_PAGES: BrochurePage[] = [
  {
    number: 1,
    src: '/assets/aistudio/01_ac61814b.webp',
    width: 1440,
    height: 960,
    alt: 'Shelters Star Presents — MAG City, Meydan Studio Brochure Cover',
  },
  {
    number: 2,
    src: '/assets/aistudio/02_8ee408a7.webp',
    width: 1440,
    height: 960,
    alt: 'Upgraded Studio for Rent in MAG City, Meydan',
  },
  {
    number: 3,
    src: '/assets/aistudio/03_28e02219.webp',
    width: 1440,
    height: 960,
    alt: 'Studio filled with custom upgrades and furnishings — 413 sq. ft, high floor, private balcony, reserved parking',
  },
  {
    number: 4,
    src: '/assets/aistudio/04_59a24983.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 4',
  },
  {
    number: 5,
    src: '/assets/aistudio/05_c16e8543.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 5',
  },
  {
    number: 6,
    src: '/assets/aistudio/06_85952bba.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 6',
  },
  {
    number: 7,
    src: '/assets/aistudio/07_8cd6dd11.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 7',
  },
  {
    number: 8,
    src: '/assets/aistudio/08_592cdaa8.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 8',
  },
  {
    number: 9,
    src: '/assets/aistudio/09_06ed85b9.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 9',
  },
  {
    number: 10,
    src: '/assets/aistudio/10_f212792f.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 10',
  },
  {
    number: 11,
    src: '/assets/aistudio/11_5686a88d.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 11',
  },
  {
    number: 12,
    src: '/assets/aistudio/12_dd5b90f1.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 12',
  },
  {
    number: 13,
    src: '/assets/aistudio/13_d42a468b.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 13',
  },
  {
    number: 14,
    src: '/assets/aistudio/14_2ee8ffef.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 14',
  },
  {
    number: 15,
    src: '/assets/aistudio/15_5c1ba0c4.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 15',
  },
  {
    number: 16,
    src: '/assets/aistudio/16_f08a6038.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 16',
  },
  {
    number: 17,
    src: '/assets/aistudio/17_381e5370.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 17',
  },
  {
    number: 18,
    src: '/assets/aistudio/18_3dc1fff7.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 18',
  },
  {
    number: 19,
    src: '/assets/aistudio/19_3dc66543.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 19',
  },
  {
    number: 20,
    src: '/assets/aistudio/20_c3fb9311.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 20',
  },
  {
    number: 21,
    src: '/assets/aistudio/21_20e172d7.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 21',
  },
  {
    number: 22,
    src: '/assets/aistudio/22_fc3f0438.webp',
    width: 1200,
    height: 800,
    alt: 'MAG City, Meydan studio apartment — brochure photo page 22',
  },
  {
    number: 23,
    src: '/assets/aistudio/23_27d7857a.webp',
    width: 1440,
    height: 960,
    alt: 'MAG City, Meydan location map and drive times to Business Bay, Downtown Dubai, Dubai Design District, Meydan Racecourse, and Dubai Hills Mall',
  },
  {
    number: 24,
    src: '/assets/aistudio/MAG_Cost_Breakdown_Reasonable_Offers_971df38c.webp',
    width: 1536,
    height: 1024,
    alt: 'Cost Breakdown — Yearly Rent AED 55,000, DEWA Deposit AED 2,155, Security Deposit AED 5,500, Agency Commission AED 3,000 + 5% VAT. Reasonable offers from serious tenants will be considered.',
    id: COST_BREAKDOWN_ID,
  },
  {
    number: 25,
    src: '/assets/aistudio/25_97a455d6.webp',
    width: 1440,
    height: 960,
    alt: 'Why Rent With Us — Verified & Secure Rental, Save Time & Avoid Hassles, Clear Terms & Total Transparency, Complete Move-in Assistance, Ongoing Support After Move-in',
  },
];
