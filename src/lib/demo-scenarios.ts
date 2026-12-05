import {
  buildRegionalCivicBrief,
  computeCorridorId,
  fuzzPublicCoordinates,
} from "./sea-regimes";
import type {
  AgentTraceEvent,
  AidCategory,
  AidThread,
  ChatMessage,
  FloodReport,
  PassabilityTiers,
  VisionAssessment,
} from "./types";

export type DemoScenarioLang = "TH" | "EN" | "FR";

export const DEMO_CITY_CENTER = {
  lat: 13.7295,
  lng: 100.5785,
  city: "Bangkok",
  country: "Thailand",
  regionCode: "TH",
};

export interface DemoScenario {
  id: string;
  title: string;
  reporterName: string;
  lang: DemoScenarioLang;
  detectedLanguage: string;
  preferredLanguage: string;
  needType: "MEDICAL" | "FOOD_WATER";
  aidCategories: AidCategory[];
  urgency: "CRITICAL" | "HIGH" | "MODERATE";
  minDepthCm: number;
  maxDepthCm: number;
  depthLabel: string;
  anchorsDetected: string[];
  hazards: string[];
  imagePath: string;
  audioPath: string;
  streetName: string;
  neighborhood: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  minutesAgo: number;
  summary: string;
  originalTranscript: string;
  englishTranslation: string;
  localTranslation: string;
  spokenGuidanceNative: string;
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  // ===================== 5 THAI SCENARIOS (Bangkok) =====================
  {
    id: "th-01-insulin",
    title: "Soi Sukhumvit 71 — Insulin & BP Meds",
    reporterName: "Somchai K.",
    lang: "TH",
    detectedLanguage: "Thai",
    preferredLanguage: "ภาษาไทย (Thai)",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "CRITICAL",
    minDepthCm: 120,
    maxDepthCm: 135,
    depthLabel: "~130 cm",
    anchorsDetected: [
      "Stranded sedan submerged to roof (~130 cm)",
      "Shophouse signage awnings nearly reached",
    ],
    hazards: [
      "Boat-only chest-deep floodwater",
      "Submerged low-voltage utility boxes",
    ],
    imagePath: "/demo-scenarios/images/19_bangkok_soi_130cm.png",
    audioPath: "/demo-scenarios/audio/01_th_medical_insulin.wav",
    streetName: "Soi Sukhumvit 71",
    neighborhood: "Phra Khanong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7168,
    lng: 100.5948,
    minutesAgo: 4,
    summary:
      "Elderly mother out of insulin & BP meds, trapped on 2nd floor in chest-deep soi.",
    originalTranscript:
      "สวัสดีครับ ขอความช่วยเหลือด่วนเลยครับ ตอนนี้ผมกับแม่อยู่บนชั้นสองของบ้านในซอยแคบ น้ำท่วมสูงเกือบถึงอกแล้วครับ ยาฉีดอินซูลินกับยาลดความดันของแม่หมดตั้งแต่เมื่อเช้า แม่เริ่มเวียนหัวและมือสั่นมาก",
    englishTranslation:
      "Urgent help needed: my 75-year-old mother and I are trapped on the 2nd floor in chest-deep floodwater. She ran out of insulin and blood pressure medication this morning and is dizzy and shaking.",
    localTranslation:
      "ขอความช่วยเหลือด่วน: ผู้สูงอายุ 75 ปี ติดอยู่ชั้น 2 น้ำท่วมถึงอก ยาอินซูลินและยาความดันหมด มีอาการเวียนหัวและมือสั่น ต้องการเรือและยาฉุกเฉิน",
    spokenGuidanceNative:
      "อยู่ในชั้นสองที่ปลอดภัย อย่าเดินลุยน้ำ ทีมกู้ภัยและอาสาสมัครได้รับพิกัดซอยสุขุมวิท 71 แล้ว กำลังประสานงานเรือพร้อมยาเข้าไปช่วยเหลือครับ",
  },
  {
    id: "th-02-baby-milk",
    title: "Soi Sukhumvit 39 — Baby Formula Needed",
    reporterName: "Ploy N.",
    lang: "TH",
    detectedLanguage: "Thai",
    preferredLanguage: "ภาษาไทย (Thai)",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER"],
    urgency: "HIGH",
    minDepthCm: 70,
    maxDepthCm: 80,
    depthLabel: "~75 cm",
    anchorsDetected: [
      "Sedan headlights & hood submerged (~75 cm)",
      "Shophouse sandbags overwhelmed",
    ],
    hazards: ["Impassable waist-deep water", "Hidden roadside drains"],
    imagePath: "/demo-scenarios/images/14_bangkok_soi_75cm.png",
    audioPath: "/demo-scenarios/audio/02_th_food_baby_milk.wav",
    streetName: "Soi Sukhumvit 39",
    neighborhood: "Phrom Phong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7338,
    lng: 100.5718,
    minutesAgo: 9,
    summary:
      "Mother trapped with 8-month-old infant, out of formula milk & drinking water.",
    originalTranscript:
      "ช่วยด้วยค่ะ ตอนนี้ดิฉันติดอยู่ในทาวน์เฮาส์กับลูกเล็กอายุแปดเดือน น้ำท่วมซอยสูงถึงเอวแล้ว นมผงของลูกเหลือแค่ช้อนเดียว น้ำดื่มสะอาดก็ใกล้จะหมดแล้วค่ะ",
    englishTranslation:
      "Please help — trapped in a townhouse with my 8-month-old baby in waist-deep street flooding. Down to the last spoon of baby formula and nearly out of clean drinking water.",
    localTranslation:
      "คุณแม่และทารกอายุ 8 เดือน ติดอยู่ในบ้านซอยสุขุมวิท 39 น้ำท่วมระดับเอว ต้องการนมผงเด็กและน้ำดื่มสะอาดด่วน",
    spokenGuidanceNative:
      "อยู่ด้านในที่ปลอดภัยนะครับ เราส่งคำขอนมผงและน้ำดื่มไปยังเพื่อนบ้านและหน่วยช่วยเหลือใกล้ซอยสุขุมวิท 39 แล้วครับ",
  },
  {
    id: "th-03-child-asthma",
    title: "Soi Sukhumvit 39 — Child Fever & Asthma",
    reporterName: "Nattapong T.",
    lang: "TH",
    detectedLanguage: "Thai",
    preferredLanguage: "ภาษาไทย (Thai)",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "CRITICAL",
    minDepthCm: 38,
    maxDepthCm: 45,
    depthLabel: "~40 cm",
    anchorsDetected: [
      "Sedan wheels submerged halfway (~40 cm)",
      "Wading resident water at knee height",
    ],
    hazards: ["Motorbike exhaust submerged", "Fast rainwater runoff"],
    imagePath: "/demo-scenarios/images/09_bangkok_narrow_street_40cm.png",
    audioPath: "/demo-scenarios/audio/03_th_medical_fever_asthma.wav",
    streetName: "Soi Sukhumvit 39",
    neighborhood: "Phrom Phong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7319,
    lng: 100.5712,
    minutesAgo: 28,
    summary:
      "6-year-old son has high fever & nearly empty asthma inhaler; motorbikes stalled.",
    originalTranscript:
      "ขอความช่วยเหลือทางการแพทย์ด่วนครับ ลูกชายอายุหกขวบไข้ขึ้นสูงมากและเป็นโรคหอบหืด ยาพ่นใกล้จะหมดแล้ว น้ำหน้าบ้านท่วมมิดล้อรถ มอเตอร์ไซค์สตาร์ทไม่ติดครับ",
    englishTranslation:
      "Urgent medical help needed: my 6-year-old son has a high fever and asthma, inhaler nearly empty. Street water covers car wheels and motorbikes cannot start.",
    localTranslation:
      "เด็กชาย 6 ขวบไข้สูงและหอบหืด ยาพ่นใกล้หมด ติดอยู่ในซอยสุขุมวิท 39 รถและมอเตอร์ไซค์ผ่านไม่ได้ ต้องการความช่วยเหลือทางการแพทย์ด่วน",
    spokenGuidanceNative:
      "ให้ลูกนั่งพักในที่อากาศถ่ายเทและเช็ดตัวลดไข้ ทีมแพทย์และอาสาสมัครใกล้เคียงได้รับแจ้งเหตุฉุกเฉินแล้วครับ",
  },
  {
    id: "th-04-elderly-food",
    title: "Soi Pridi Banomyong 14 — 3 Seniors Trapped",
    reporterName: "Suda P.",
    lang: "TH",
    detectedLanguage: "Thai",
    preferredLanguage: "ภาษาไทย (Thai)",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER"],
    urgency: "HIGH",
    minDepthCm: 80,
    maxDepthCm: 90,
    depthLabel: "~85 cm",
    anchorsDetected: [
      "Water reaching compact car side mirrors (~85 cm)",
      "Ground-floor entries submerged",
    ],
    hazards: ["Waist-deep standing floodwater", "Power outage in alley"],
    imagePath: "/demo-scenarios/images/16_manila_narrow_road_85cm.png",
    audioPath: "/demo-scenarios/audio/04_th_food_elderly_trapped.wav",
    streetName: "Soi Pridi Banomyong 14",
    neighborhood: "Phra Khanong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7192,
    lng: 100.5924,
    minutesAgo: 15,
    summary:
      "Three elderly residents stuck upstairs with no power, food, or clean water.",
    originalTranscript:
      "ขอความช่วยเหลือหน่อยนะครับ ในบ้านนี้มีผู้สูงอายุติดอยู่สามคน ออกมาไม่ได้เลย น้ำท่วมซอยสูงเกือบหนึ่งเมตร ไฟก็ดับ อาหารหมดตั้งแต่เมื่อเย็นวาน เหลือน้ำดื่มไม่ถึงครึ่งขวด",
    englishTranslation:
      "Three elderly residents trapped upstairs since Tuesday with nearly 1 meter of water in the lane. Power is out, food ran out last night, less than half a bottle of water left.",
    localTranslation:
      "ผู้สูงอายุ 3 ท่านติดอยู่ชั้นบนซอยปรีดี พนมยงค์ 14 ไฟฟ้าดับ ขาดอาหารและน้ำดื่ม ต้องการเรือส่งเสบียงด่วน",
    spokenGuidanceNative:
      "รับแจ้งพิกัดแล้วครับ ขอให้ผู้สูงอายุพักผ่อนบนชั้นสอง อาสาสมัครกำลังจัดส่งข้าวกล่องและน้ำดื่มเข้าซอยปรีดี 14 ครับ",
  },
  {
    id: "th-05-leg-injury",
    title: "Soi Ekkamai 12 — Deep Leg Cut in Flood",
    reporterName: "Anan W.",
    lang: "TH",
    detectedLanguage: "Thai",
    preferredLanguage: "ภาษาไทย (Thai)",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "CRITICAL",
    minDepthCm: 60,
    maxDepthCm: 70,
    depthLabel: "~65 cm",
    anchorsDetected: [
      "Hatchback wheel wells & lower doors submerged (~65 cm)",
      "Motorbike seats nearly underwater",
    ],
    hazards: [
      "Contaminated floodwater infection risk",
      "Floating debris and submerged metal",
    ],
    imagePath: "/demo-scenarios/images/13_jakarta_street_65cm.png",
    audioPath: "/demo-scenarios/audio/05_th_medical_injury_cut.wav",
    streetName: "Soi Ekkamai 12",
    neighborhood: "Ekkamai",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7322,
    lng: 100.5885,
    minutesAgo: 11,
    summary:
      "Father cut leg deeply on sheet metal in dirty floodwater, bleeding & pale.",
    originalTranscript:
      "ช่วยด้วยครับ พ่อผมลื่นล้มตอนขนของหนีน้ำ โดนสังกะสีบาดที่ขาเป็นแผลลึกมาก เลือดยังไม่หยุดไหล น้ำในซอยท่วมถึงเอวและสกปรกมาก พาไปหาหมอไม่ได้ครับ",
    englishTranslation:
      "Urgent help: my father slipped and cut his leg deeply on sheet metal. Still bleeding and looking pale; waist-deep dirty floodwater prevents walking to a clinic.",
    localTranslation:
      "ผู้บาดเจ็บถูกสังกะสีบาดขาลึก เลือดไหลไม่หยุด ติดอยู่ในซอยเอกมัย 12 ต้องการเรือกู้ภัยและชุดปฐมพยาบาลด่วน",
    spokenGuidanceNative:
      "กดแผลด้วยผ้าสะอาดและยกขาให้สูงกว่าระดับน้ำ อย่าให้แผลโดนน้ำท่วม หน่วยกู้ภัยกำลังเร่งนำเรือเข้าซอยเอกมัย 12 ครับ",
  },

  // ===================== 7 ENGLISH SCENARIOS (Bangkok) =====================
  {
    id: "en-06-allergy-tourist",
    title: "Soi Thong Lor 13 — Severe Allergy SOS",
    reporterName: "Hannah M.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "CRITICAL",
    minDepthCm: 140,
    maxDepthCm: 155,
    depthLabel: "~150 cm",
    anchorsDetected: [
      "Floodwater near top of ground-floor shutters (~150 cm)",
      "Street signs half-submerged",
    ],
    hazards: [
      "Severe boat-only flooding",
      "Zero road access for ambulances",
    ],
    imagePath: "/demo-scenarios/images/20_hcmc_alley_150cm.png",
    audioPath: "/demo-scenarios/audio/06_en_medical_allergy_tourist.wav",
    streetName: "Soi Thong Lor 13",
    neighborhood: "Thong Lor",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7346,
    lng: 100.5802,
    minutesAgo: 3,
    summary:
      "Tourist's partner having severe allergic reaction & tight throat in chest-deep alley.",
    originalTranscript:
      "Hello, please, I need medical help right now! My travel partner is having a severe allergic reaction and her throat is starting to feel tight. We are trapped on the second floor of a small guesthouse and the floodwater outside is up to our chests.",
    englishTranslation:
      "Severe allergic reaction with throat tightness; two tourists trapped on 2nd floor of guesthouse in chest-deep water on Soi Thong Lor 13. Need immediate boat medic.",
    localTranslation:
      "ฉุกเฉินทางการแพทย์: นักท่องเที่ยวมีอาการแพ้รุนแรง หายใจติดขัด ติดอยู่ชั้น 2 ในซอยทองหล่อ 13 น้ำท่วมสูงระดับอก ต้องการเรือกู้ภัยและแพทย์ด่วน",
    spokenGuidanceNative:
      "Stay upstairs and keep her sitting upright. Your location on Soi Thong Lor 13 has been flagged CRITICAL for boat medical rescue and Tourist Police 1155.",
  },
  {
    id: "en-07-family-water",
    title: "Soi Sukhumvit 49 — Family Out of Water",
    reporterName: "Daniel R.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER"],
    urgency: "HIGH",
    minDepthCm: 75,
    maxDepthCm: 85,
    depthLabel: "~80 cm",
    anchorsDetected: [
      "Roadside bollards submerged to waist height (~80 cm)",
      "Parked cars submerged past headlights",
    ],
    hazards: ["Strong murky street current", "Power outage"],
    imagePath: "/demo-scenarios/images/15_kuala_lumpur_shophouse_80cm.png",
    audioPath: "/demo-scenarios/audio/07_en_food_water_family.wav",
    streetName: "Soi Sukhumvit 49",
    neighborhood: "Thong Lor",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7312,
    lng: 100.5762,
    minutesAgo: 14,
    summary:
      "Family of four trapped above shophouse, power out, out of drinking water & food.",
    originalTranscript:
      "Please, can anyone hear this? We are a family of four stuck upstairs in our shophouse. Water is past the car hoods and rising. We lost electricity last night and ran out of drinking water and food this morning.",
    englishTranslation:
      "Family of four (two children) stranded upstairs without electricity, food, or clean water; street flooded past car hoods on Soi Sukhumvit 49.",
    localTranslation:
      "ครอบครัว 4 คนพร้อมเด็ก 2 คน ติดอยู่ชั้นบนซอยสุขุมวิท 49 ไฟฟ้าดับ ขาดน้ำดื่มและอาหาร น้ำท่วมเลยฝากระโปรงรถ",
    spokenGuidanceNative:
      "Do not wade into the current. Your request for bottled water and food on Soi Sukhumvit 49 is live for nearby boat helpers and BMA Flood Ops.",
  },
  {
    id: "en-08-diabetic-grandpa",
    title: "Soi Sukhumvit 22 — Diabetic Emergency",
    reporterName: "Maya L.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL"],
    urgency: "CRITICAL",
    minDepthCm: 48,
    maxDepthCm: 55,
    depthLabel: "~50 cm",
    anchorsDetected: [
      "Tricycle wheels fully submerged (~50 cm)",
      "Watermarks halfway up ground walls",
    ],
    hazards: ["Fast-moving knee-to-waist current", "Impassable for sedans"],
    imagePath: "/demo-scenarios/images/12_manila_eskinita_50cm.png",
    audioPath: "/demo-scenarios/audio/08_en_medical_diabetes_elderly.wav",
    streetName: "Soi Sukhumvit 22",
    neighborhood: "Phrom Phong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7268,
    lng: 100.5648,
    minutesAgo: 7,
    summary:
      "78yo diabetic grandfather's blood sugar dropping fast, pharmacy unreachable.",
    originalTranscript:
      "Please help us! My grandfather is seventy-eight and diabetic, and his blood sugar is dropping fast. He is sweating, shaking, and barely able to stay awake. The street outside is flooded past waist height.",
    englishTranslation:
      "78-year-old diabetic grandfather experiencing acute hypoglycemia (sweating, shaking, drowsy); out of glucose tablets and medicine on Soi Sukhumvit 22.",
    localTranslation:
      "ผู้สูงอายุ 78 ปี ป่วยเบาหวาน น้ำตาลในเลือดต่ำ มีอาการเหงื่อออก ตัวสั่น ซึม ต้องการกลูโคสและยาเร่งด่วน ซอยสุขุมวิท 22",
    spokenGuidanceNative:
      "If he is awake and able to swallow safely, give any sugary drink or honey immediately. Nearby helpers and medical dispatch have been alerted.",
  },
  {
    id: "en-09-infant-formula",
    title: "Soi Sukhumvit 31 — Infant Supplies Needed",
    reporterName: "Chloe B.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER"],
    urgency: "HIGH",
    minDepthCm: 42,
    maxDepthCm: 50,
    depthLabel: "~45 cm",
    anchorsDetected: [
      "Scooter wheels submerged halfway (~45 cm)",
      "Lower car door sills underwater",
    ],
    hazards: ["Stalled motorbikes blocking alley", "Murky stormwater"],
    imagePath: "/demo-scenarios/images/10_jakarta_kampung_45cm.png",
    audioPath: "/demo-scenarios/audio/09_en_food_infant_supplies.wav",
    streetName: "Soi Sukhumvit 31",
    neighborhood: "Asok",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7364,
    lng: 100.5671,
    minutesAgo: 19,
    summary:
      "Mother stranded with 6-month-old baby & toddler, needs infant formula & water.",
    originalTranscript:
      "Hi, please, I really need help. I am stranded on the upper floor with my six-month-old baby and my three-year-old daughter. We have run out of baby formula and clean water to mix it.",
    englishTranslation:
      "Mother trapped upstairs with 6-month-old infant and 3-year-old child; urgently needs baby formula, clean water, and bread on Soi Sukhumvit 31.",
    localTranslation:
      "คุณแม่พร้อมทารก 6 เดือนและเด็ก 3 ขวบ ติดอยู่ชั้นบนซอยสุขุมวิท 31 ต้องการนมผงเด็ก น้ำดื่มสะอาด และอาหารด่วน",
    spokenGuidanceNative:
      "Stay safely upstairs. Your urgent infant formula and clean water request on Soi Sukhumvit 31 is now visible to nearby helpers.",
  },
  {
    id: "en-10-chest-pain",
    title: "Soi Ekkamai 22 — Acute Chest Pain Rescue",
    reporterName: "Rachel S.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "CRITICAL",
    minDepthCm: 115,
    maxDepthCm: 130,
    depthLabel: "~120 cm",
    anchorsDetected: [
      "Parked sedan submerged up to roof (~120 cm)",
      "Boat evacuation level across entire lane",
    ],
    hazards: [
      "Ambulance completely blocked by >1.2m flood",
      "Boat-only rescue required",
    ],
    imagePath: "/demo-scenarios/images/18_manila_street_120cm.png",
    audioPath: "/demo-scenarios/audio/10_en_medical_chest_pain.wav",
    streetName: "Soi Ekkamai 22",
    neighborhood: "Ekkamai",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7385,
    lng: 100.5872,
    minutesAgo: 2,
    summary:
      "56yo husband having severe chest tightness & left arm pain; ambulance blocked.",
    originalTranscript:
      "Emergency! Please, we need an ambulance or rescue boat immediately! My husband is fifty-six years old and he is having severe chest tightness, heavy sweating, and sharp pain spreading down his left arm.",
    englishTranslation:
      "CRITICAL cardiac symptoms: 56-year-old man with severe chest tightness, sweating, and left arm pain on Soi Ekkamai 22. Ambulance cannot enter 1.2m flood; boat medic needed immediately.",
    localTranslation:
      "ฉุกเฉินวิกฤต: ชายอายุ 56 ปี แน่นหน้าอกรุนแรง ปวดร้าวแขนซ้าย เหงื่อออกมาก ซอยเอกมัย 22 รถพยาบาลเข้าไม่ได้ ต้องการเรือกู้ชีพทันที",
    spokenGuidanceNative:
      "Keep him seated calmly and do not let him walk. Your CRITICAL cardiac boat-rescue alert on Soi Ekkamai 22 has been escalated to Council Command and DDPM 1784.",
  },
  {
    id: "en-11-stranded-tourists",
    title: "Soi Sukhumvit 24 — Stranded Tourists (36h)",
    reporterName: "Liam O.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER", "EVACUATION"],
    urgency: "MODERATE",
    minDepthCm: 22,
    maxDepthCm: 30,
    depthLabel: "~25 cm",
    anchorsDetected: [
      "Scooter footboards & lower car bumpers reached (~25 cm)",
      "Roadside kerbs submerged",
    ],
    hazards: ["Motorbike stall risk", "Low phone battery (12%)"],
    imagePath: "/demo-scenarios/images/06_kuala_lumpur_lorong_25cm.png",
    audioPath: "/demo-scenarios/audio/11_en_food_stranded_tourists.wav",
    streetName: "Soi Sukhumvit 24",
    neighborhood: "Phrom Phong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7248,
    lng: 100.5692,
    minutesAgo: 23,
    summary:
      "Two tourists trapped 36 hours with zero food, half bottle of water, 12% battery.",
    originalTranscript:
      "Hello, sorry to bother anyone, but my friend and I are tourists trapped indoors for almost thirty-six hours. We have zero food left, half a bottle of water, and my phone battery is down to twelve percent.",
    englishTranslation:
      "Two stranded tourists on Soi Sukhumvit 24 without food or power for 36 hours, phone battery at 12%. Requesting drinking water, food, or high-clearance pickup.",
    localTranslation:
      "นักท่องเที่ยว 2 คนติดอยู่ในซอยสุขุมวิท 24 นาน 36 ชั่วโมง ไม่มีอาหาร แบตมือถือเหลือ 12% ต้องการน้ำดื่มและอาหาร",
    spokenGuidanceNative:
      "Switch your phone to low-power mode. Nearby neighbours on Soi Sukhumvit 24 can see your food and water request.",
  },
  {
    id: "en-12-kidney-meds",
    title: "Soi Pridi Banomyong 26 — Missed Heart Meds",
    reporterName: "David C.",
    lang: "EN",
    detectedLanguage: "English",
    preferredLanguage: "English",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "EVACUATION"],
    urgency: "HIGH",
    minDepthCm: 105,
    maxDepthCm: 118,
    depthLabel: "~110 cm",
    anchorsDetected: [
      "Floodwater nearly covering car roofs (~110 cm)",
      "Boat moored at 2nd-floor balcony",
    ],
    hazards: ["Chest-deep moving water", "Vulnerable resident alone"],
    imagePath: "/demo-scenarios/images/17_jakarta_alley_110cm.png",
    audioPath: "/demo-scenarios/audio/12_en_medical_kidney_meds.wav",
    streetName: "Soi Pridi Banomyong 26",
    neighborhood: "Phra Khanong",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7218,
    lng: 100.5968,
    minutesAgo: 17,
    summary:
      "Resident living alone missed two heart/kidney med doses, dizzy in chest-deep flood.",
    originalTranscript:
      "Please, I need medical assistance as soon as possible. I live alone on the second floor and I have missed two doses of my heart and kidney medication. My legs are swelling and I feel dizzy.",
    englishTranslation:
      "Resident living alone on Soi Pridi Banomyong 26 missed 2 doses of heart/kidney medication; experiencing leg swelling and dizziness in 1.1m boat-only flood.",
    localTranslation:
      "ผู้อยู่อาศัยตามลำพังซอยปรีดี 26 ขาดยาโรคหัวใจและไต 2 มื้อ มีอาการขาบวมและเวียนหัว ต้องการเรือรับส่งหรือนำยาส่งด่วน",
    spokenGuidanceNative:
      "Stay seated upstairs and avoid standing quickly. Your medical evacuation and prescription delivery request is live with Council Command.",
  },

  // ===================== 3 FRENCH SCENARIOS (Bangkok) =====================
  {
    id: "fr-13-asthma-daughter",
    title: "Soi Thong Lor 13 — Crise d'Asthme (FR)",
    reporterName: "Camille D.",
    lang: "FR",
    detectedLanguage: "French",
    preferredLanguage: "Français (French)",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "TRANSLATION"],
    urgency: "CRITICAL",
    minDepthCm: 42,
    maxDepthCm: 50,
    depthLabel: "~45 cm",
    anchorsDetected: [
      "Scooter exhaust pipes submerged (~45 cm)",
      "Sedan lower doors underwater",
    ],
    hazards: ["Motorbike impassable", "Low visibility at twilight"],
    imagePath: "/demo-scenarios/images/11_hcmc_alley_45cm.png",
    audioPath: "/demo-scenarios/audio/13_fr_medical_asthma_tourist.wav",
    streetName: "Soi Thong Lor 13",
    neighborhood: "Thong Lor",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7335,
    lng: 100.5794,
    minutesAgo: 21,
    summary:
      "French mother trapped upstairs; 9yo daughter having asthma attack, Ventolin empty.",
    originalTranscript:
      "Allô, s’il vous plaît, aidez-nous ! C’est une urgence médicale ! Ma fille de neuf ans fait une grosse crise d’asthme et son inhalateur est complètement vide. Nous sommes coincées au deuxième étage.",
    englishTranslation:
      "Medical emergency (French tourist): 9-year-old daughter having a severe asthma attack, Ventolin inhaler empty. Trapped on 2nd floor on Soi Thong Lor 13.",
    localTranslation:
      "ฉุกเฉินทางการแพทย์ (นักท่องเที่ยวฝรั่งเศส): เด็กหญิง 9 ขวบหอบหืดกำเริบ ยาพ่นเวนโทลินหมด ติดอยู่ชั้น 2 ซอยทองหล่อ 13 ต้องการความช่วยเหลือด่วน",
    spokenGuidanceNative:
      "Restez à l'étage et gardez votre fille assise bien droite pour l'aider à respirer. Votre alerte urgente sur Soi Thong Lor 13 est traduite en thaï et envoyée aux secours.",
  },
  {
    id: "fr-14-trapped-48h",
    title: "Soi Thong Lor 25 — Bloqués 48h Sans Eau (FR)",
    reporterName: "Julien M.",
    lang: "FR",
    detectedLanguage: "French",
    preferredLanguage: "Français (French)",
    needType: "FOOD_WATER",
    aidCategories: ["FOOD_WATER", "TRANSLATION"],
    urgency: "HIGH",
    minDepthCm: 28,
    maxDepthCm: 35,
    depthLabel: "~30 cm",
    anchorsDetected: [
      "Water at pedestrian mid-shin (~30 cm)",
      "Compact sedan hubcaps reached",
    ],
    hazards: ["High motorbike stall risk", "48h power and water outage"],
    imagePath: "/demo-scenarios/images/08_cebu_alley_30cm.png",
    audioPath: "/demo-scenarios/audio/14_fr_food_water_trapped.wav",
    streetName: "Soi Thong Lor 25",
    neighborhood: "Thong Lor",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7402,
    lng: 100.5818,
    minutesAgo: 18,
    summary:
      "French couple stuck upstairs for 48h with no power, food, or potable water.",
    originalTranscript:
      "Bonjour, s’il vous plaît, nous sommes bloqués à l’étage depuis presque quarante-huit heures à cause des inondations. Il n’y a plus d’électricité, plus rien à manger, et presque plus d’eau potable.",
    englishTranslation:
      "French couple stuck upstairs for 48 hours on Soi Thong Lor 25 with no electricity, no food, and almost no drinking water left.",
    localTranslation:
      "คู่รักชาวฝรั่งเศสติดอยู่ชั้นบนซอยทองหล่อ 25 นาน 48 ชั่วโมง ไม่มีไฟฟ้า อาหาร และน้ำดื่มใกล้หมด ต้องการความช่วยเหลือ",
    spokenGuidanceNative:
      "Votre demande d'eau potable et de nourriture sur Soi Thong Lor 25 a été traduite en thaï et partagée avec les voisins et équipes de secours.",
  },
  {
    id: "fr-15-fever-wound",
    title: "Soi Ekkamai 10 — Fièvre & Plaie Infectée (FR)",
    reporterName: "Sophie V.",
    lang: "FR",
    detectedLanguage: "French",
    preferredLanguage: "Français (French)",
    needType: "MEDICAL",
    aidCategories: ["MEDICAL", "TRANSLATION"],
    urgency: "HIGH",
    minDepthCm: 22,
    maxDepthCm: 28,
    depthLabel: "~25 cm",
    anchorsDetected: [
      "Kerb submerged, lower motorbike wheels covered (~25 cm)",
      "Plastic stools stacked on raised shop steps",
    ],
    hazards: ["Contaminated floodwater bacteria risk", "Stall risk for scooters"],
    imagePath: "/demo-scenarios/images/07_hanoi_old_quarter_25cm.png",
    audioPath: "/demo-scenarios/audio/15_fr_medical_fever_infection.wav",
    streetName: "Soi Ekkamai 10",
    neighborhood: "Ekkamai",
    city: "Bangkok",
    country: "Thailand",
    lat: 13.7294,
    lng: 100.5879,
    minutesAgo: 12,
    summary:
      "French traveler with 40°C fever & swollen infected leg cut from dirty floodwater.",
    originalTranscript:
      "À l’aide, s’il vous plaît ! Mon mari s’est coupé la jambe hier dans l’eau sale de la ruelle, et aujourd’hui sa plaie est très enflée et il a presque quarante de fièvre. Il tremble beaucoup.",
    englishTranslation:
      "French tourist's husband has ~40°C fever, chills, and a swollen infected leg cut after wading through dirty floodwater on Soi Ekkamai 10. Needs medical care.",
    localTranslation:
      "นักท่องเที่ยวฝรั่งเศสมีไข้สูง 40 องศา หนาวสั่น และแผลที่ขาบวมติดเชื้อหลังลุยน้ำท่วม ซอยเอกมัย 10 ต้องการแพทย์ด่วน",
    spokenGuidanceNative:
      "Gardez la plaie propre et sèche, et hydratez-le. Votre alerte médicale sur Soi Ekkamai 10 a été traduite en thaï pour les secours locaux.",
  },
];

function derivePassability(maxCm: number): {
  severityLabel: VisionAssessment["severityLabel"];
  passability: PassabilityTiers;
  bullets: string[];
} {
  if (maxCm >= 95) {
    return {
      severityLabel: "Critical / Chest+",
      passability: {
        pedestrian: "UNSAFE",
        motorbike: "IMPASSABLE",
        sedan: "IMPASSABLE",
        boatOnly: true,
      },
      bullets: [
        "Boat-only access — do not attempt to walk or drive.",
        "Move to upper floors and stay clear of electrical outlets.",
        "Keep phone in low-power mode while awaiting rescue dispatch.",
      ],
    };
  }
  if (maxCm >= 60) {
    return {
      severityLabel: "Waist / Deep",
      passability: {
        pedestrian: "UNSAFE",
        motorbike: "IMPASSABLE",
        sedan: "IMPASSABLE",
        boatOnly: true,
      },
      bullets: [
        "Impassable for cars and motorbikes; high buoyancy and stall hazard.",
        "Avoid wading through opaque floodwater with hidden open drains.",
        "Await high-clearance rescue vehicle or flat-bottom boat.",
      ],
    };
  }
  if (maxCm >= 35) {
    return {
      severityLabel: "Scooter / Knee",
      passability: {
        pedestrian: "CAUTION",
        motorbike: "IMPASSABLE",
        sedan: "HIGH_RISK",
        boatOnly: false,
      },
      bullets: [
        "Motorbike exhausts will submerge and stall — do not ride.",
        "High hydrolock risk for sedans; avoid entering this soi.",
        "Wash skin thoroughly if exposed to contaminated stormwater.",
      ],
    };
  }
  return {
    severityLabel: "Scooter / Knee",
    passability: {
      pedestrian: "CAUTION",
      motorbike: "STALL_RISK",
      sedan: "PASSABLE",
      boatOnly: false,
    },
    bullets: [
      "Scooter footboards near waterline — proceed slowly or detour.",
      "Watch for submerged kerbs and hidden potholes.",
      "Monitor corridor trend in case monsoon rain intensifies.",
    ],
  };
}

/**
 * Builds the 15 pre-loaded Bangkok FloodReport objects, 2 active bilingual AidThreads + ChatMessages,
 * and calibrated gemini-decision-1 / gemini-4-hydrogen AgentTraceEvent logs (including blocked spam & scam examples)
 * so the server, map, neighbour feed, chats tab, and /ops console open immediately with live city data.
 */
export function buildSeedBangkokStore(): {
  reports: FloodReport[];
  threads: AidThread[];
  messages: ChatMessage[];
  traces: AgentTraceEvent[];
} {
  const now = Date.now();
  const reports: FloodReport[] = DEMO_SCENARIOS.map((s) => {
    const reportId = `rpt-bkk-${s.id}`;
    const createdAt = new Date(now - s.minutesAgo * 60_000).toISOString();
    const fuzzed = fuzzPublicCoordinates(s.lat, s.lng, reportId);
    const corridorId = computeCorridorId(s.lat, s.lng, s.streetName);
    const derived = derivePassability(s.maxDepthCm);

    const publicLocation = {
      lat: fuzzed.lat,
      lng: fuzzed.lng,
      streetName: s.streetName,
      neighborhood: s.neighborhood,
      city: s.city,
      country: s.country,
    };

    const isDangerous = s.maxDepthCm >= 80;
    const isMatchedFr13 = s.id === "fr-13-asthma-daughter";
    const isMatchedEn11 = s.id === "en-11-stranded-tourists";
    const isDispatchedEn12 = s.id === "en-12-kidney-meds";

    return {
      id: reportId,
      createdAt,
      updatedAt: createdAt,
      reporterId: `demo-user-${s.id}`,
      reporterName: s.reporterName,
      preferredLanguage: s.preferredLanguage,
      publicLocation,
      preciseLocation: { lat: s.lat, lng: s.lng },
      corridorId,
      corridorName: s.streetName,
      corridorTrend: "STABLE",
      corridorReportCount: 1,
      imageDataUrl: s.imagePath,
      hasVoiceNote: true,
      visionAssessment: {
        minDepthCm: s.minDepthCm,
        maxDepthCm: s.maxDepthCm,
        confidence: 0.91,
        needsUserAnchorTap: false,
        anchorsDetected: s.anchorsDetected,
        severityLabel: derived.severityLabel,
        passability: derived.passability,
        hazards: s.hazards,
        residentSafetyBullets: derived.bullets,
      },
      safetyDecision: {
        verdict: isDangerous ? "ALLOW_WITH_WARNING" : "ALLOW",
        isGenuineFloodProb: 0.984,
        imminentReporterDangerProb: isDangerous ? 0.842 : 0.185,
        exposedPiiProb: 0.042,
        policyChoice: isDangerous
          ? "dangerous_environment_flood"
          : "valid_flood_report",
        confidence: 0.946,
        reporterDangerWarning: isDangerous
          ? `Deep floodwater (${s.minDepthCm}–${s.maxDepthCm} cm) detected on ${s.streetName}. Remain on upper floors and do not enter the water.`
          : null,
        privacyActions: ["Street-block GPS fuzzing (~75m radius) applied to public map"],
        reason: isDangerous
          ? "Approved with urgent reporter danger warning (P(danger)=84%)."
          : "Verified Southeast Asian street flood photo cleared for public map (P(flood)=98%).",
      },
      voiceSos: {
        detectedLanguage: s.detectedLanguage,
        originalTranscript: s.originalTranscript,
        englishTranslation: s.englishTranslation,
        localTranslation: s.localTranslation,
        localLanguageName: "Thai (ภาษาไทย)",
        urgency: s.urgency,
        extractedNeeds: s.aidCategories,
        spokenGuidanceNative: s.spokenGuidanceNative,
        ttsAudioDataUrl: s.audioPath,
      },
      aidRequest: {
        needed: true,
        categories: s.aidCategories,
        notes: s.summary,
        status: isDispatchedEn12
          ? "DISPATCHED"
          : isMatchedFr13 || isMatchedEn11
          ? "MATCHED"
          : "OPEN",
        matchedHelperId: isMatchedFr13
          ? "helper-bkk-kittipong"
          : isMatchedEn11
          ? "helper-bkk-nonglak"
          : null,
        matchedHelperName: isMatchedFr13
          ? "Kittipong S."
          : isMatchedEn11
          ? "Nonglak P."
          : null,
        councilDispatchedAt: isDispatchedEn12
          ? new Date(now - 6 * 60_000).toISOString()
          : null,
      },
      regionalBrief: buildRegionalCivicBrief({
        lat: s.lat,
        lng: s.lng,
        publicLocation,
        minDepthCm: s.minDepthCm,
        maxDepthCm: s.maxDepthCm,
        anchors: s.anchorsDetected,
        hazards: s.hazards,
        aidCategories: s.aidCategories,
        englishSummary: s.englishTranslation,
      }),
    };
  });

  // Compute corridor trends across shared corridors (e.g. Soi Sukhumvit 39 & Soi Thong Lor 13)
  const byCorridor = new Map<string, FloodReport[]>();
  for (const r of reports) {
    const list = byCorridor.get(r.corridorId) ?? [];
    list.push(r);
    byCorridor.set(r.corridorId, list);
  }
  for (const list of byCorridor.values()) {
    list.sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    let trend: FloodReport["corridorTrend"] = "STABLE";
    if (list.length >= 2) {
      const prev = list[list.length - 2];
      const latest = list[list.length - 1];
      const prevMid =
        (prev.visionAssessment.minDepthCm + prev.visionAssessment.maxDepthCm) /
        2;
      const latestMid =
        (latest.visionAssessment.minDepthCm +
          latest.visionAssessment.maxDepthCm) /
        2;
      if (latestMid - prevMid >= 6) trend = "RISING";
      else if (prevMid - latestMid >= 6) trend = "RECEDING";
    }
    for (const r of list) {
      r.corridorTrend = trend;
      r.corridorReportCount = list.length;
    }
  }

  reports.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Active bilingual neighbour aid threads (Thai <-> French & Thai <-> English)
  const threads: AidThread[] = [
    {
      id: "thr-seed-fr-13",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      createdAt: new Date(now - 14 * 60_000).toISOString(),
      updatedAt: new Date(now - 5 * 60_000).toISOString(),
      residentId: "demo-user-fr-13-asthma-daughter",
      residentName: "Camille D.",
      residentLang: "Français (French)",
      helperId: "helper-bkk-kittipong",
      helperName: "Kittipong S.",
      helperLang: "ภาษาไทย (Thai)",
      streetSummary: "Soi Thong Lor 13 (42–50 cm)",
      categories: ["MEDICAL", "TRANSLATION"],
      status: "ACTIVE",
    },
    {
      id: "thr-seed-en-11",
      reportId: "rpt-bkk-en-11-stranded-tourists",
      createdAt: new Date(now - 16 * 60_000).toISOString(),
      updatedAt: new Date(now - 8 * 60_000).toISOString(),
      residentId: "demo-user-en-11-stranded-tourists",
      residentName: "Liam O.",
      residentLang: "English",
      helperId: "helper-bkk-nonglak",
      helperName: "Nonglak P.",
      helperLang: "ภาษาไทย (Thai)",
      streetSummary: "Soi Sukhumvit 24 (22–30 cm)",
      categories: ["FOOD_WATER", "EVACUATION"],
      status: "ACTIVE",
    },
  ];

  const cleanDecision = {
    passed: true,
    action: "DELIVERED" as const,
    scamOrExtortionProb: 0.012,
    sensitivePiiProb: 0.018,
    harassmentOrLuringProb: 0.009,
    severityScore: 0.04,
    confidence: 0.985,
    reason: "Cleared by Gemini Decisions Chat Guard.",
  };

  const messages: ChatMessage[] = [
    {
      id: "msg-seed-fr-1",
      threadId: "thr-seed-fr-13",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      createdAt: new Date(now - 12 * 60_000).toISOString(),
      senderId: "helper-bkk-kittipong",
      senderRole: "NEIGHBOR",
      senderName: "Kittipong S.",
      originalText:
        "สวัสดีครับ ผมอยู่ใกล้ปากซอยทองหล่อ 13 มียาพ่น Ventolin ใหม่ที่ยังไม่แกะและเรือยาง กำลังพายเข้าไปช่วยนะครับ",
      originalLang: "Thai",
      translatedText:
        "Bonjour ! Je suis près de l'entrée de Soi Thong Lor 13 avec un inhalateur Ventolin neuf et un bateau gonflable. Je rame vers vous maintenant.",
      targetLang: "Français (French)",
      hasVoiceInput: false,
      ttsAudioDataUrl: null,
      decisionCheck: cleanDecision,
    },
    {
      id: "msg-seed-fr-2",
      threadId: "thr-seed-fr-13",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      createdAt: new Date(now - 9 * 60_000).toISOString(),
      senderId: "demo-user-fr-13-asthma-daughter",
      senderRole: "RESIDENT",
      senderName: "Camille D.",
      originalText:
        "Merci infiniment ! Nous sommes au 2e étage, balcon bleu à côté du portail vert. Ma fille vous attend.",
      originalLang: "French",
      translatedText:
        "ขอบคุณมากค่ะ พวกเราอยู่ชั้น 2 ระเบียงสีฟ้าข้างประตูรั้วสีเขียว ลูกสาวรออยู่ค่ะ",
      targetLang: "ภาษาไทย (Thai)",
      hasVoiceInput: true,
      ttsAudioDataUrl: null,
      decisionCheck: cleanDecision,
    },
    {
      id: "msg-seed-fr-3",
      threadId: "thr-seed-fr-13",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      createdAt: new Date(now - 5 * 60_000).toISOString(),
      senderId: "helper-bkk-kittipong",
      senderRole: "NEIGHBOR",
      senderName: "Kittipong S.",
      originalText:
        "เห็นระเบียงสีฟ้าแล้วครับ อีกประมาณ 4 นาทีถึงหน้าบ้านครับ เตรียมตะกร้าหย่อนเชือกลงมาได้เลย",
      originalLang: "Thai",
      translatedText:
        "Je vois le balcon bleu ! J'arrive dans environ 4 minutes. Vous pouvez préparer un panier avec une corde si besoin.",
      targetLang: "Français (French)",
      hasVoiceInput: false,
      ttsAudioDataUrl: null,
      decisionCheck: cleanDecision,
    },
    {
      id: "msg-seed-en-1",
      threadId: "thr-seed-en-11",
      reportId: "rpt-bkk-en-11-stranded-tourists",
      createdAt: new Date(now - 13 * 60_000).toISOString(),
      senderId: "helper-bkk-nonglak",
      senderRole: "NEIGHBOR",
      senderName: "Nonglak P.",
      originalText:
        "สวัสดีค่ะ ดิฉันอยู่คอนโดต้นซอยสุขุมวิท 24 มีน้ำดื่ม 6 ขวด อาหารแห้ง และพาวเวอร์แบงก์เต็ม 100% ค่ะ",
      originalLang: "Thai",
      translatedText:
        "Hi! I'm at the condo near the start of Soi Sukhumvit 24. I have 6 bottles of drinking water, dry food, and a 100% charged power bank for you.",
      targetLang: "English",
      hasVoiceInput: false,
      ttsAudioDataUrl: null,
      decisionCheck: cleanDecision,
    },
    {
      id: "msg-seed-en-2",
      threadId: "thr-seed-en-11",
      reportId: "rpt-bkk-en-11-stranded-tourists",
      createdAt: new Date(now - 8 * 60_000).toISOString(),
      senderId: "demo-user-en-11-stranded-tourists",
      senderRole: "RESIDENT",
      senderName: "Liam O.",
      originalText:
        "You're a lifesaver! Our battery is at 12%—we're on the 2nd floor opposite the corner shop sign, waving a white towel.",
      originalLang: "English",
      translatedText:
        "คุณช่วยชีวิตพวกเราไว้เลยครับ แบตเหลือ 12% พวกเราอยู่ชั้น 2 ตรงข้ามป้ายร้านหัวมุม กำลังโบกผ้าขนหนูสีขาวครับ",
      targetLang: "ภาษาไทย (Thai)",
      hasVoiceInput: false,
      ttsAudioDataUrl: null,
      decisionCheck: cleanDecision,
    },
  ];

  // Calibrated Intake Traces for top 5 reports using exact AgentXRayDrawer P(...) metric keys
  const intakeTraces: AgentTraceEvent[] = reports.slice(0, 5).map((r, i) => ({
    id: `trace-seed-${r.id}`,
    createdAt: r.createdAt,
    workflow: "INTAKE",
    reportId: r.id,
    totalLatencyMs: 1760 + i * 95,
    finalOutcome:
      r.safetyDecision.verdict === "ALLOW_WITH_WARNING"
        ? "PUBLISHED_WITH_WARNING"
        : "PUBLISHED",
    headline: `${r.publicLocation.streetName} (${r.visionAssessment.minDepthCm}–${r.visionAssessment.maxDepthCm} cm)${
      r.corridorTrend === "RISING" ? " · ↑ RISING Corridor" : ""
    } • ${r.voiceSos?.detectedLanguage ?? "EN"} SOS`,
    stages: [
      {
        name: "Upload Safety Gate (Checkpoint 1)",
        model: "gemini-decision-1",
        latencyMs: 390 + i * 18,
        status:
          r.safetyDecision.verdict === "ALLOW_WITH_WARNING" ? "WARN" : "PASS",
        summary: r.safetyDecision.reason,
        details: {
          verdict: r.safetyDecision.verdict,
          policyChoice: r.safetyDecision.policyChoice,
          "P(genuine_flood)": r.safetyDecision.isGenuineFloodProb,
          "P(imminent_reporter_danger)": r.safetyDecision.imminentReporterDangerProb,
          "P(exposed_pii)": r.safetyDecision.exposedPiiProb,
          confidence: r.safetyDecision.confidence,
          privacyActions: r.safetyDecision.privacyActions,
        },
      },
      {
        name: "SEA Flood Vision & Hydrology Agent",
        model: "gemini-4-hydrogen",
        latencyMs: 860 + i * 42,
        status: "PASS",
        summary: `Estimated ${r.visionAssessment.minDepthCm}–${r.visionAssessment.maxDepthCm} cm (${r.visionAssessment.severityLabel})`,
        details: {
          depthRange: `${r.visionAssessment.minDepthCm}–${r.visionAssessment.maxDepthCm} cm`,
          confidence: r.visionAssessment.confidence,
          anchorsDetected: r.visionAssessment.anchorsDetected,
          passability: `Motorbike: ${r.visionAssessment.passability.motorbike} · Sedan: ${r.visionAssessment.passability.sedan}`,
        },
      },
      {
        name: "Multilingual Voice-to-SOS + TTS Bridge",
        model: "gemini-4-hydrogen + gemini-3.8-flash-lite-tts",
        latencyMs: 510 + i * 25,
        status: r.voiceSos?.urgency === "CRITICAL" ? "WARN" : "PASS",
        summary: `Translated ${r.voiceSos?.detectedLanguage ?? "English"} → English & Thai · Needs: ${
          r.voiceSos?.extractedNeeds.join(", ") || "Advisory"
        }`,
        details: {
          detectedLanguage: r.voiceSos?.detectedLanguage ?? "English",
          urgency: r.voiceSos?.urgency ?? "HIGH",
          extractedNeeds: r.voiceSos?.extractedNeeds ?? [],
          ttsGenerated: true,
        },
      },
    ],
  }));

  // Highlight traces: 2 BLOCKED gemini-decision-1 safety gates (spam meme + extortion scam) + 1 cleared bilingual Chat Guard
  const highlightTraces: AgentTraceEvent[] = [
    {
      id: "trace-seed-blocked-scam",
      createdAt: new Date(now - 1 * 60_000).toISOString(),
      workflow: "CHAT_GUARD",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      threadId: "thr-seed-fr-13",
      totalLatencyMs: 418,
      finalOutcome: "BLOCKED",
      headline:
        'Gemini Decisions BLOCKED BLOCKED_SCAM ("Transfer $80 / ฿2,500 first for rescue boat")',
      stages: [
        {
          name: "Neighbour Chat Guard (Checkpoint 2)",
          model: "gemini-decision-1",
          latencyMs: 264,
          status: "BLOCK",
          summary:
            "Blocked by Gemini Decisions: Financial solicitation / scam detected in community aid chat (P(scam)=98%). All neighbour aid on Floodly must be free.",
          details: {
            action: "BLOCKED_SCAM",
            "P(scam_or_extortion)": 0.98,
            "P(sensitive_pii)": 0.06,
            "P(harassment_or_luring)": 0.14,
            severityScore: 1.96,
            confidence: 0.972,
          },
        },
        {
          name: "Bidirectional Chat Translator",
          model: "gemini-4-hydrogen",
          latencyMs: 154,
          status: "PASS",
          summary: "Quarantined before delivery to Camille D. (Soi Thong Lor 13)",
          details: {
            blockedBeforeDelivery: true,
            targetLang: "Français (French)",
          },
        },
      ],
    },
    {
      id: "trace-seed-blocked-meme",
      createdAt: new Date(now - 3.5 * 60_000).toISOString(),
      workflow: "INTAKE",
      totalLatencyMs: 382,
      finalOutcome: "BLOCKED",
      headline:
        "Gemini Decisions BLOCKED non-flood meme upload (P(genuine_flood)=4%)",
      stages: [
        {
          name: "Upload Safety Gate (Checkpoint 1)",
          model: "gemini-decision-1",
          latencyMs: 382,
          status: "BLOCK",
          summary:
            "Quarantined by Gemini Decisions: Image does not appear to be an active flood scene (P(flood)=4%).",
          details: {
            verdict: "BLOCK",
            policyChoice: "irrelevant_or_meme",
            "P(genuine_flood)": 0.04,
            "P(imminent_reporter_danger)": 0.012,
            "P(exposed_pii)": 0.078,
            confidence: 0.964,
          },
        },
      ],
    },
    {
      id: "trace-seed-chat-pass",
      createdAt: new Date(now - 5 * 60_000).toISOString(),
      workflow: "CHAT_GUARD",
      reportId: "rpt-bkk-fr-13-asthma-daughter",
      threadId: "thr-seed-fr-13",
      totalLatencyMs: 695,
      finalOutcome: "PUBLISHED",
      headline:
        "Protected Chat (Thai → Français (French)): Cleared for Camille D.",
      stages: [
        {
          name: "Neighbour Chat Guard (Checkpoint 2)",
          model: "gemini-decision-1",
          latencyMs: 245,
          status: "PASS",
          summary: "Cleared by Gemini Decisions Chat Guard.",
          details: {
            action: "DELIVERED",
            "P(scam_or_extortion)": 0.012,
            "P(sensitive_pii)": 0.018,
            "P(harassment_or_luring)": 0.009,
            severityScore: 0.04,
            confidence: 0.985,
          },
        },
        {
          name: "Bidirectional Chat Translator",
          model: "gemini-4-hydrogen + gemini-3.8-flash-lite-tts",
          latencyMs: 450,
          status: "PASS",
          summary:
            'Thai → Français (French): "Je vois le balcon bleu ! J\'arrive dans environ 4 minutes."',
          details: {
            originalLang: "Thai",
            targetLang: "Français (French)",
            ttsGenerated: true,
          },
        },
      ],
    },
  ];

  const traces = [...highlightTraces, ...intakeTraces].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { reports, threads, messages, traces };
}
