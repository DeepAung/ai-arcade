# Pixel Grove — Game Requirements

> เอกสารนี้สำหรับให้ Claude Code (หรือนักพัฒนา) ใช้เป็นแหล่งความจริงเดียวของเกม
> อัปเดต: 2026-12-15 · ภาษา: อธิบายเป็นไทย, ชื่อตัวแปร/โค้ดเป็นอังกฤษ

## 0. วิธีอ่านเอกสารนี้ (สำหรับ AI agent)

- ป้ายสถานะ:
  - **[LOCKED]** ตัดสินแล้ว ห้ามเปลี่ยนตัวเลขหรือกฎโดยไม่ถามเจ้าของเกมก่อน
  - **[PRELIM]** แนวทางเบื้องต้น ใช้สร้างโครงได้ ตัวเลขยังปรับได้
  - **[OPEN]** ยังไม่ตัดสิน ห้ามเดาเอง ให้ถามก่อน หรือทำเป็นค่าที่ตั้งค่าได้ (config)
- Block 1–2 = **[LOCKED]** ทั้งหมด ยกเว้นที่ระบุไว้ · Block 3–4 = **[PRELIM]**
- ตัวเลขทุกตัวใน Block 1–2 ผ่านการจำลองและเดโมแล้ว ควรเก็บไว้ในไฟล์ config ไฟล์เดียว (เช่น `config/balance.ts`)
- หมวด 9 (Invariants) คือ test ที่ต้องผ่านเสมอ

---

## 1. ภาพรวมเกม

เกม pixel art แนวปลูกและผสมพันธุ์ต้นไม้ (สไตล์ Stardew Valley, UI ภาษาอังกฤษ)

- **Block 1 — เมล็ดและการผสม:** ผสม 2 เมล็ดเพื่อค้นพบ "สายพันธุ์" ใหม่แบบ Infinite Craft ไม่มีที่สิ้นสุด
- **Block 2 — ผลผลิต:** ต้นให้ผลที่มี Tier, Quality, Mutation, Affix และราคา
- **Block 3 — เป้าหมาย:** เป้าหมาย 3 สาย, เควสต์รายวัน, การประกวด
- **Block 4 — เศรษฐกิจ:** Gold / Gem / คริปโต, ตลาด, Merchant, Lootbox, NFT, ตัวคุมเงินเฟ้อ

### คำศัพท์ (สำคัญมาก — แยกให้ชัด)

| คำ | ความหมาย |
|---|---|
| **Line (สายพันธุ์)** | ชนิดต้นไม้ เช่น Apple, Amber Melon · มี **ชื่อเดียว หน้าตาเดียว** ทั้งเซิร์ฟเวอร์ · Codex นับแค่ Line |
| **Seed (เมล็ด)** | ของในถุงผู้เล่น 1 เม็ด อ้างถึง Line + มียีน V/B/L และ trait ของตัวเอง |
| **Tree (ต้น)** | เมล็ดที่ปลูกอยู่ในกระถาง ต่างจากต้นอื่นในสายเดียวกันได้แค่ **ยีน V/B/L และ trait** |
| **Recipe (สูตร)** | คู่ Line (A,B) → Line ใหม่ บันทึกถาวรทั้งเซิร์ฟเวอร์ |
| **Base line** | 8 สายพื้นฐาน เมล็ดไม่มีวันหมด |
| **Bred line** | สายที่เกิดจากการผสม เมล็ดใช้แล้วหมด |

---

## 2. Block 1 — เมล็ดและการผสม [LOCKED]

### 2.1 Data model

```ts
type LocusName = 'shape' | 'leaf' | 'fshape' | 'fcolor' | 'pattern';
type Genotype = Record<LocusName, [number, number]>; // index into ALLELES[locus]

interface Line {
  id: number;
  name: string;              // ชื่อเดียวของสาย (AI เสนอ 3 ผู้ค้นพบเลือก 1)
  depth: number;             // base = 0
  parents: [number, number] | null;
  mu: [number, number, number];   // ค่าเฉลี่ยยีน V,B,L ของสาย
  h2: number;                // heritability
  affinity: [string, string];// trait ประจำสาย (น้ำหนัก ×3 ตอนสุ่ม trait ใหม่)
  genotype: Genotype;        // ล็อกถาวร = หน้าตาของสาย
  signaturePart: number | null; // index ใน SIGNATURE_PARTS (base = null)
  W0: number;                // น้ำหนักผลฐาน (kg) base = 0.2
  isBase: boolean;
  discoverer?: PlayerId;     // First Finder มีคนเดียวต่อสาย
  coDiscoverers?: PlayerId[];
  artUrl?: string;           // ภาพสร้างครั้งเดียวต่อสาย
}

interface Seed {
  uid: string;
  line: number;
  genes: [number, number, number]; // V (ความเร็วโต), B (จำนวน/น้ำหนักผล), L (คุณภาพ) ช่วง 0..10
  traits: string[];                // สูงสุด 2
}
// หมายเหตุ: Seed ไม่เก็บ genotype ของตัวเอง หน้าตาอ่านจาก Line เสมอ
```

### 2.2 หน้าตา (5 ตำแหน่ง, 46 แบบ)

Dominance: `D` (เด่น) > `I` (กลาง) > `R` (ด้อย)

```js
const ALLELES = {
 shape:  [['Round','D'],['Bush','D'],['Tall','I'],['Cone','I'],['Spreading','I'],['Droop','R'],['Spiky','R'],['Palm','R']],
 leaf:   [['Forest','D','#2f6b2a'],['Leaf','D','#4b9a34'],['Lime','I','#8cc63f'],['Olive','I','#7d8a2e'],['Teal','I','#2a9d8f'],['Golden','I','#d8b030'],['Autumn','I','#d9762b'],['Sky','R','#5aa9e6'],['Silver','R','#b8c4cc'],['Crimson','R','#b3263a'],['Purple','R','#7b4bc4'],['Midnight','R','#2b2f6b']],
 fshape: [['Round','D'],['Pear','I'],['Oval','I'],['Cluster','I'],['Pod','R'],['Star','R']],
 fcolor: [['Red','D','#d6392f'],['Orange','D','#f08a1c'],['Yellow','I','#f2d13a'],['Lime','I','#a8d92a'],['Pink','I','#f27fa5'],['Coral','I','#ff7f60'],['Blue','R','#3b5bdb'],['Purple','R','#7a3fb5'],['Black','R','#2a2230'],['White pearl','R','#f2eee6'],['Gold','R','#e8b923'],['Teal','R','#20b2aa']],
 pattern:[['Plain','D'],['Ripple','I'],['Bands','I'],['Rings','I'],['Mosaic','R'],['Lace','R'],['Starburst','R'],['Golden spiral','R']]
};
const SIGNATURE_PARTS = ['Thorn crown','Lantern','Ribbon','Bird','Mushroom','Crescent','Star topper','Vines'];
```

**Phenotype (สิ่งที่แสดงออก) ต่อตำแหน่ง:**
- dominance ต่างกัน → แสดงตัวที่เด่นกว่า
- allele เดียวกัน → แสดงตัวนั้น
- dominance เท่ากันแต่ต่าง allele → `leaf` และ `fcolor` แสดงเป็นสองโทน, ตำแหน่งอื่นแสดงตัวที่ index ต่ำกว่า

**กฎหน้าตาผูกกับสาย:** Mendel + กลายพันธุ์ใช้ **เฉพาะตอนสายใหม่เกิด** จากนั้น genotype ล็อกถาวร ต้นทุกต้นในสายเดียวกันหน้าตาเหมือนกัน (ต่างได้แค่ overlay ของ trait)

### 2.3 Base lines (8 สาย)

| Line | shape | leaf | fshape | fcolor | pattern | μ V/B/L | h² | affinity (ตัวแรก = trait ที่ติดมากับเมล็ด) |
|---|---|---|---|---|---|---|---|---|
| Apple | Round/Droop | Leaf/Purple | Round/Round | Red/Red | Plain/Plain | 5/5/5 | 0.7 | Glossy, Twin fruit |
| Pear | Tall/Tall | Lime/Lime | Pear/Pear | Lime/Gold | Plain/Golden spiral | 4/7/4 | 0.6 | Big leaves, Perennial |
| Plum | Droop/Droop | Forest/Forest | Round/Star | Purple/Purple | Ripple/Ripple | 5/4/6 | 0.4 | Weeping, Dewy |
| Pine Berry | Cone/Palm | Teal/Silver | Cluster/Cluster | Blue/Blue | Bands/Bands | 7/4/4 | 0.5 | Mossy, Thick trunk |
| Fig | Spreading/Spreading | Olive/Purple | Pear/Pear | Black/Black | Rings/Mosaic | 3/7/5 | 0.6 | Freckled, Evergreen |
| Lemon | Spiky/Spiky | Leaf/Leaf | Oval/Oval | Yellow/Gold | Plain/Golden spiral | 7/5/3 | 0.7 | Striped fruit, Curly |
| Peach | Bush/Droop | Leaf/Leaf | Round/Star | Pink/Pink | Plain/Mosaic | 4/5/6 | 0.5 | Blossoming, Heart fruit |
| Moon Lychee | Tall/Palm | Silver/Silver | Cluster/Cluster | White pearl/White pearl | Lace/Lace | 3/3/9 | 0.3 | Glowing fruit, Variegated |

- ทุกสาย V+B+L = 15 เด่นคนละด้าน
- **เมล็ดพื้นฐานไม่ถูกใช้หมด** ไม่ว่าปลูกเดี่ยวหรือผสม (เหมือนธาตุตั้งต้นของ Infinite Craft)
- เมล็ดพื้นฐานติด trait = `affinity[0]` 1 ตัว และ genes = μ ของสาย

### 2.4 Traits (22) และ Affix ที่ปลดล็อก

`[name, class, affixName, affixBonus%]` · class: C=Common, R=Rare, E=Epic, L=Legendary

```js
const TRAITS = [
 ['Glossy','C','Shiny',5],['Freckled','C','Speckled',5],['Curly','C','Curled stem',5],['Mossy','C','Earthy',5],
 ['Twin fruit','C','Twin',5],['Big leaves','C','Shaded',5],['Pale bark','C','Pale',5],['Striped fruit','C','Striped',8],
 ['Tiny fruit','C','Mini',5],['Thick trunk','C','Sturdy',5],['Perennial','C','Seasoned',5],
 ['Variegated','R','Marbled',10],['Twisted','R','Spiral',10],['Heart fruit','R','Heart-shaped',12],['Weeping','R','Teardrop',10],
 ['Dewy','R','Juicy',10],['Blossoming','R','Fragrant',10],['Evergreen','R','Evergreen',10],
 ['Albino','E','Pure white',20],['Glowing fruit','E','Glowing',25],['Crystal veins','E','Crystalline',25],
 ['Shimmering','L','Shimmer',50]];
const TRAIT_CLASS_WEIGHT = { C: 0.60, R: 0.30, E: 0.09, L: 0.01 };
```

trait มีผล 3 แบบ: เปลี่ยน overlay หน้าต้น · ปลดล็อก affix ของผล · บางตัวเพิ่มรอบเก็บ (Perennial, Evergreen) หรือเพิ่มโอกาส mutation ×2 (Dewy, Crystal veins, Glowing fruit, Shimmering)

### 2.5 การผสม (cross)

```
P_DISC  = 0.4   // คู่ที่ยังไม่มีสูตร: โอกาสเกิดสายใหม่
P_KNOWN = 1.0   // คู่ที่มีสูตรแล้ว: ได้สายตามสูตรเสมอ
MUT     = 0.01  // กลายพันธุ์ต่อตำแหน่ง ตอนสายใหม่เกิดเท่านั้น
NEW_TRAIT_CHANCE = 0.03
MAX_TRAITS = 2
```

```
cross(A: Seed, B: Seed):
  if A.line == B.line:            line = A.line
  else:
    key = (min(A.line,B.line), max(A.line,B.line))
    if recipes[key] exists:       line = recipes[key]              // P_KNOWN = 1.0
    elif rand() < P_DISC:         line = createNewLine(A, B, key)  // บันทึก recipes[key] ถาวรทั้งเซิร์ฟเวอร์
    else:                         line = pick([A.line, B.line])    // 50/50 ไม่บันทึกสูตร
  L = lines[line]
  avg = (A.genes + B.genes) / 2
  genes[i] = clamp(round(L.mu[i] + L.h2 * (avg[i] - L.mu[i]) + Normal(0, 0.8)), 0, 10)
  traits = unique(A.traits ∪ B.traits) แต่ละตัวเก็บไว้ด้วยโอกาส 50%
  if rand() < 0.03: เพิ่ม rollNewTrait(L.affinity)   // สุ่ม class ตามน้ำหนัก แล้วสุ่มตัวในคลาส (affinity ×3)
  ถ้า traits > 2: ตัดทิ้งแบบสุ่มจนเหลือ 2
  return Seed{ line, genes, traits }   // หน้าตามาจาก L.genotype เสมอ

createNewLine(A, B, key):
  depth = max(LA.depth, LB.depth) + 1
  mu = round(avg ของยีนจริงของพ่อแม่)
  h2 = round2(mean(LA.h2, LB.h2))
  affinity = [pick(LA.affinity), pick(LB.affinity)]
  genotype[locus] = [ LA.genotype[locus][rand 0/1], LB.genotype[locus][rand 0/1] ]  แต่ละ allele มีโอกาส 1% สุ่มเป็น allele ใดก็ได้ในตำแหน่งนั้น
  signaturePart = hash(key) % 8
  W0 = mean(LA.W0, LB.W0) × Uniform(0.9, 1.1)
  name = (AI naming → ผู้ค้นพบเลือก 1 ใน 3)
  art  = (AI art pipeline, ครั้งเดียว)
```

- **ไม่มีระบบ pity** (ตัดสินแล้ว) คนลองคู่เดิมพลาดไม่ได้โอกาสเพิ่ม
- **ผสมในกระถาง** (เจ้าของเกมตัดสิน 15 ธ.ค. 2026): เลือก 2 เมล็ดที่กระถางว่าง ลูกที่ได้คือต้นในกระถางนั้นเลย ไม่ผ่านถุง · คู่ที่ผู้เล่นยังไม่รู้ผล = ต้นปริศนา ไม่บอกสาย และแสดงเวลาเป็น "ไม่เกิน" ของกรณีที่ช้าที่สุด (สายใหม่โตช้ากว่าพ่อแม่ ถ้าแสดงเวลาจริงจะเดาผลได้)
- **เปิดลุ้นตอนสุก:** เห็นสาย แล้วเลือกได้ 1 อย่าง: เก็บผล หรือเก็บต้นเป็นเมล็ด 1 เม็ด (ไม่ได้ผล) · เลือกเก็บเมล็ดได้จนกว่าจะเก็บเกี่ยวรอบแรก
- **First Finder:** จองได้ตอนผสม ยืนยัน**ตอนเปิดลุ้น** (เดิม: ตอนเก็บเกี่ยวรอบแรก) ถ้ามีหลายคนได้สายเดียวกัน คนที่ผสมก่อนได้ First Finder (มี **คนเดียวต่อสาย**) คนอื่นได้ Co-discoverer
- **สองคนผสมคู่เดียวกันพร้อมกัน:** ตัดสินจากลำดับที่ contract settle การผสม ไม่ใช่ลำดับที่กดเปิด · คนแรกเป็นคนสร้างสายและตั้งชื่อคนเดียว · คนที่สองได้สายเดียวกัน (หน้าตาและชื่อเดียวกัน) พร้อมป้าย Co-discoverer ไม่มีขั้นตั้งชื่อ · ถ้าคนแรกยังไม่ตั้งชื่อ แสดง "Unnamed line" แล้วอัปเดตเองเมื่อมีชื่อ
- บนเชนตอนนี้ contract ยังยืนยัน First Finder ตอน harvest รอบแรกของ NFT (ต้อง redeploy ถ้าจะให้ตรงกับข้อบน)

### 2.6 ปลูกเดี่ยว

- ปลูกเมล็ดเดียวโดยไม่ผสม = ต้นเป็นสายเดิม ยีนและ trait เหมือนเมล็ดทุกอย่าง (ไม่สุ่มใหม่)
- ใช้เพื่อเก็บผล ได้เมล็ดคืนแบบเดียวกับต้นอื่น **ไม่มีโบนัสขยายพันธุ์**

### 2.7 เวลาโต รอบเก็บ เมล็ดคืน

```
T_minutes = min(20 × 1.8^depth, 1440) × (1 − 0.03·V) × (GrowthTonic ? 0.8 : 1) × X
X = clamp(exp(Normal(0, 0.15)), 0.75, 1.5)
rounds = Evergreen ? 3 : Perennial ? 2 : 1     // แต่ละรอบโตใหม่ด้วย T เท่าเดิม ครบแล้วกระถางว่าง
seed return ต่อรอบเก็บ: bred line = โอกาส 10% ได้เมล็ด 1 เม็ด (ยีน+trait เหมือนต้น) · base line ไม่ต้องคืน (ใช้ไม่หมดอยู่แล้ว)
```

### 2.8 Buff และสภาพอากาศ

| ชื่อ | ประเภท | ผล |
|---|---|---|
| Growth Tonic | buff ผู้เล่น | เวลาโต ×0.8 |
| Bloom Feed | buff ผู้เล่น | +1 ผลต่อรอบ |
| Rich Compost | buff ผู้เล่น | +10% โอกาสดัน Quality ขึ้น 1 ขั้น |
| Lucky Charm | buff ผู้เล่น | โอกาส affix ต่อผล 25% → 35% |
| Rain / Snow / Golden hour / Meteor night | สภาพอากาศ | เปิด mutation ตอนเก็บเกี่ยว (หมวด 3.3) |
| Rainbow | อีเวนต์ | ต้นที่กำลังโตได้ลุ้น mutation Rainbow |

### 2.9 ชื่อและภาพของสายใหม่

**ชื่อ (ต่อสาย ไม่ใช่ต่อต้น):**
- ใช้ LLM ขนาดเล็กราคาถูก · input: ชื่อพ่อแม่, phenotype 5 ตำแหน่ง, signature part, affinity · output JSON 3 ชื่อ
- กรองชื่อซ้ำกับสายที่มี, คำหยาบ, เครื่องหมายการค้า · ผู้ค้นพบเลือก 1 · ชื่อถาวร
- ต้นในสายเดียวกัน **ห้าม** ได้ชื่อใหม่ตาม trait (แสดง trait เป็นป้ายแทน) · ถ้าจะมีชื่อเล่นต้น = ส่วนตัว ไม่นับ Codex ไม่มี First Finder ไม่ mint

**ภาพ (สร้างครั้งเดียวต่อสาย แล้ว cache):**
- prompt สร้างจากตารางกฎ: phenotype + signature part → คำบรรยาย
- สี key สำหรับแยกชิ้นส่วนอัตโนมัติ: ใบ `#00FF00`, ผล `#FF00FF`, ลำต้น `#8B4513` (ถ้าโมเดลรักษาสีไม่ได้ ให้แยกชิ้นจากกลุ่มสีแทน)
- pipeline อัตโนมัติ: generate → quantize palette → แยก mask → เพิ่มเฟรมไหว → ตรวจเกณฑ์ (gates) → ไม่ผ่านลองใหม่สูงสุด 5 ครั้ง (seed+1) → cache
- overlay ของ trait และเอฟเฟกต์ Legendary/Mythic เป็นชั้นซ้อนที่ใช้ร่วมทุกสาย ไม่ต้องสร้างภาพใหม่
- โมเดลที่แนะนำ **[OPEN — รอทดสอบ]**: Retro Diffusion (RD Fast เป็นค่าเริ่มต้น, RD Pro สำหรับ depth ≥ 4) · สำรอง PixelLab
- ถ้าลง Steam ต้องแจ้งว่ามีเนื้อหาที่ AI สร้างระหว่างเล่น

---

## 3. Block 2 — ผลผลิต [LOCKED]

### 3.1 จำนวนผลและ Tier

```
fruitsPerRound = 1 + floor(B / 5) + (BloomFeed ? 1 : 0)
tier: t = 0; while (t < 5 && rand() < 0.30) t++      // สุ่มล้วน ไม่มี pity
```

| Tier | โอกาส | ราคาฐาน |
|---|---|---|
| Common | 70% | 5 |
| Uncommon | 21% | 12 |
| Rare | 6.3% | 40 |
| Epic | 1.89% | 150 |
| Legendary | 0.567% | 600 |
| Mythic | 0.243% | 2500 |

> **[OPEN]** ข้อเสนอลดเป็น Epic 2.41% / Legendary 0.25% / Mythic 0.04% (รายได้เฉลี่ยต่อผลลด ~30%) — รอเจ้าของเกมตัดสิน ให้ทำตาราง tier เป็น config

### 3.2 Quality และจังหวะเก็บ

| Quality | น้ำหนักสุ่ม | ตัวคูณราคา |
|---|---|---|
| Poor | 38 | ×0.6 |
| Normal | 32 | ×1 |
| Silver | 19 | ×1.6 |
| Gold | 9 | ×3 |
| Iridium | 2 | ×8 |

- ดันขึ้น 1 ขั้นด้วยโอกาส `0.04 × L` (+0.10 ถ้าใช้ Rich Compost), สูงสุด Iridium
- **ช่วงเก็บดีที่สุด** = `max(0.2 × T, 180 นาที)` หลังผลสุก · เก็บช้ากว่านั้น Quality −1 (ต่ำสุด Poor) · ผลไม่เน่า

### 3.3 Mutation (สูงสุด 1 แบบต่อผล ถ้าติดหลายแบบเลือกตัวคูณสูงสุด)

| Mutation | เกิดจาก | โอกาสต่อผล | ตัวคูณราคา | trait ที่เพิ่มโอกาส ×2 |
|---|---|---|---|---|
| Wet | ฝน **ตอนเก็บเกี่ยว** | 15% | ×2 | Dewy |
| Frozen | หิมะ ตอนเก็บเกี่ยว | 10% | ×3 | Crystal veins |
| Golden | Golden hour ตอนเก็บเกี่ยว | 5% | ×5 | — |
| Starlit | คืนดาวตก ตอนเก็บเกี่ยว | 3% | ×10 | Glowing fruit |
| Rainbow | อีเวนต์ระหว่างโต | 1 − (1 − 5%)^จำนวนครั้ง | ×25 | Shimmering |

### 3.4 Affix

- แต่ละ trait ของต้นมีโอกาสให้ affix ของตัวเอง 25% ต่อผล (35% ถ้า Lucky Charm)
- Combo (เช็กก่อน, 10% ต่อผลถ้าต้นมี trait ครบคู่; trait ที่ใช้ใน combo แล้วไม่ทอยเดี่ยวซ้ำ):

```js
const COMBOS = [['Harlequin','Variegated','Striped fruit',35],['Willow Coil','Twisted','Weeping',35],
 ['Romance','Heart fruit','Blossoming',40],['Moonlit','Dewy','Glowing fruit',60],
 ['Prism','Glowing fruit','Crystal veins',80],['Pearl Halo','Albino','Shimmering',120]];
```
- เก็บ affix ที่โบนัสสูงสุด 2 ตัว · โบนัสรวมไม่เกิน +150%

### 3.5 น้ำหนักและราคา

```
W = W0 × (1 + 0.03·B) × exp(Normal(0, 0.25))
price = round( tierBase × qualityMult × mutationMult × (W / W0) × (1 + affixBonus) )
```
ค่าเฉลี่ยราว 32 ต่อผลในเดโม · สุดโต่งราว 1.9 ล้าน · น้ำหนักสูงสุดของแต่ละสายบันทึกเป็นสถิติโลก

---

## 4. Block 3 — เป้าหมาย [PRELIM]

กฎร่วม: เควสต์ การประกวด และตลาดเมล็ด **ใช้เฉพาะสายที่ถูกค้นพบแล้ว**

| สาย | กิจกรรม | รางวัลระยะยาว |
|---|---|---|
| สำรวจ | ค้นพบสายใหม่ ไล่ Codex | โฉนดสายพันธุ์, เหรียญ Codex 10/50/100, ผู้บุกเบิกความลึก |
| ทำผล | ปั้นยีน รอจังหวะอากาศ | ผลโชว์ NFT, ใบสถิติโลก |
| แข่ง | ประกวดตามโจทย์ | ถ้วยรางวัล, เหรียญฤดูกาล |

- **Daily quest:** ส่งเมล็ดหรือผล · สุ่มโจทย์จากสายที่ผู้เล่นทำได้จริง · รางวัล Gold + **เมล็ดสายผสม** (ช่องทางหลักแก้เมล็ดไม่พอของคนเล่นคนเดียว) · ไม่ขอเมล็ดสายผสมบ่อย · สุ่มโจทย์ใหม่ด้วย Gem ได้
- **ประกวด:** AI แต่งโจทย์ล่วงหน้า · เงื่อนไขเน้นฝีมือ (น้ำหนัก, Quality, trait, ตระกูลสาย, Mutation) ไม่ใช้ Tier เป็นหลัก · รางวัลมาจากค่าสมัคร เผา 10% · ท็อป 3 ได้ถ้วย NFT
- **เอฟเฟกต์ Legendary/Mythic:** overlay ชุดเดียวใช้ทุกสาย แสดงในสวน ตอนประกวด และในหน้าขาย

---

## 5. Block 4 — เศรษฐกิจ [PRELIM]

### 5.1 สกุลเงิน

| | Gold | Gem | คริปโต (KUB/USDT/SOL) |
|---|---|---|---|
| ได้จาก | Merchant, เควสต์, รางวัลประกวด, ส่วนแบ่งโฉนด | ซื้อด้วยคริปโต ราคาคงที่ตาม USD (ทางเดียว) | ขาย NFT ให้ผู้เล่นอื่น |
| ใช้กับ | ตลาดเมล็ด 24 ชม., buff, ค่าสมัคร, ค่า mint, ซื้อขายผล/เมล็ดระหว่างผู้เล่น, Lootbox | ของตกแต่ง, สุ่มโจทย์ใหม่, แลก Gold ผ่าน AMM | ซื้อขาย NFT เท่านั้น |
| ถอนเป็นเงินจริง | ไม่ได้ | ไม่ได้ | ได้ |

### 5.2 ตลาดและ Merchant

- **ตลาดสุ่มเมล็ดทุก 24 ชม.:** เฉพาะสายที่ค้นพบแล้ว · จำกัดจำนวนต่อวันและต่อคน · ราคาตั้งเป็น Gem แสดงเป็น Gold ตามเรท AMM
- **ซื้อขายระหว่างผู้เล่น:** ใช้ Gold · ภาษี 5% เผาทิ้ง
- **Merchant (แบบ Black Market ของ Albion):** รับซื้อผลและเมล็ด · ราคา ∝ ความต้องการ Lootbox ÷ ของในคลัง · Lootbox ขายน้อย → รับซื้อน้อยลง · ของในคลังหายเอง ~10%/วัน
- **Lootbox:** ซื้อด้วย Gold · ของข้างในมาจากคลัง Merchant
- **AMM Gem↔Gold:** constant product (x·y=k) · ค่าธรรมเนียม 3–10% เผาทิ้ง · จำกัดราคาขยับ ±X%/วัน **[OPEN]**

### 5.3 ตัวคุมเงินเฟ้อ (รันอัตโนมัติวันละครั้ง)

```
วัด: goldPerActivePlayer, ammRate
ถ้า goldPerActivePlayer โต > 5%/สัปดาห์ (เฟ้อ):
  ปุ่ม 1: ลดราคารับซื้อของ Merchant
  ปุ่ม 2: ราคาตลาดเมล็ด + ค่า mint ตั้งเป็น Gem → ราคาใน Gold ขึ้นตามเรทเอง
  ปุ่ม 3: รางวัลเควสต์ลด Gold เพิ่มเมล็ดแทน
ถ้าฝืด: ทำกลับกันทุกปุ่ม
```

### 5.4 NFT

| กลุ่ม | NFT | เงื่อนไข/เพดาน |
|---|---|---|
| ขายได้ | โฉนดสายพันธุ์ | สายละ 1 ใบ ให้ First Finder · ได้ส่วนแบ่ง Gold เมื่อมีคนซื้อเมล็ดสายนั้นจากตลาด |
| ขายได้ | ผลโชว์ Mythic | **[LOCKED] 10 ชิ้นต่อสายต่อฤดูกาล มีเลขลำดับ** (เช่น "Moon Lychee Mythic #3/10") |
| ขายได้ | ผลโชว์ Legendary | **[LOCKED] 50 ชิ้นต่อสายต่อฤดูกาล** |
| ขายได้ | ใบสถิติโลก | ผลหนักสุดของสาย · ถูกทำลายสถิติ → ใบเดิมเป็น "อดีตแชมป์" ใบใหม่ให้คนใหม่ |
| ขายได้ | ถ้วยรางวัล | ท็อป 3 ต่อโจทย์ |
| ผูกบัญชี | เหรียญ Codex / ผู้บุกเบิกความลึก (depth 5/10/15) / เหรียญฤดูกาล | ขายไม่ได้ |
| **ห้าม mint** | เมล็ด, ผล Common–Epic, Gold, buff, ปุ๋ย, ของจาก Lootbox, ของตกแต่งจาก Gem | — |

- mint ผลโชว์: จ่ายค่า mint เป็น Gold · วันละ 1 ลูกต่อคน · ผลถูกเผาออกจากเกม · ครบเพดานแล้วยังขายให้ Merchant ได้แต่ mint ไม่ได้ · ไม่มีเพดานรวมทั้งเซิร์ฟเวอร์ต่อวัน

### 5.5 กฎกันรั่ว (ห้ามละเมิด)

1. ของจาก Lootbox ห้าม mint เป็น NFT
2. Gold ย้ายขึ้นเชนไม่ได้
3. เกมไม่ผลิตโทเค็นที่ถอนได้ ผู้เล่นได้คริปโตจากการขาย NFT ให้ผู้เล่นอื่นเท่านั้น
4. คริปโต → Gem เป็นทางเดียว

---

## 6. ข้อจำกัดภายนอก

- **Steam:** ห้ามแอปบล็อกเชนที่ออกหรือเปิดให้แลกคริปโต/NFT → ไม่ลง Steam หรือทำเวอร์ชัน Steam ที่ไม่มีคริปโต **[OPEN]**
- **กฎหมายไทย:** คำวินิจฉัยว่า Lootbox ไม่ใช่การพนัน ใช้ได้เมื่อของแลกเป็นเงินไม่ได้ (เหตุผลของกฎกันรั่วข้อ 1) · ตลาด NFT ชำระด้วยคริปโตอาจต้องขอใบอนุญาต กลต. → ปรึกษาทนาย
- **Chain:** KUB Chain (KAP-721/ERC-721 สำหรับ NFT) · ถ้า deploy บน KUB Mainnet: compile `evmVersion: "istanbul"`, ใช้ legacy tx, OpenZeppelin `@5.0.2`, ใช้ `_mint` ไม่ใช่ `_safeMint`

---

## 7. ค่าคงที่ทั้งหมดที่ต้องอยู่ใน config

```ts
export const BALANCE = {
  P_DISC: 0.4, P_KNOWN: 1.0, GENOTYPE_MUTATION: 0.01,
  NEW_TRAIT_CHANCE: 0.03, MAX_TRAITS: 2, TRAIT_INHERIT: 0.5,
  TRAIT_CLASS_WEIGHT: { C: 0.60, R: 0.30, E: 0.09, L: 0.01 }, AFFINITY_WEIGHT: 3,
  GENE_NOISE_SD: 0.8, GENE_MIN: 0, GENE_MAX: 10,
  GROW_BASE_MIN: 20, GROW_DEPTH_MULT: 1.8, GROW_CAP_MIN: 1440, GROW_V_PER_POINT: 0.03,
  GROW_NOISE_SD: 0.15, GROW_NOISE_CLAMP: [0.75, 1.5], GROWTH_TONIC: 0.8,
  BRED_SEED_RETURN: 0.10,
  TIER_STEP_P: 0.30, TIER_BASE_PRICE: [5, 12, 40, 150, 600, 2500],
  QUALITY_WEIGHTS: [38, 32, 19, 9, 2], QUALITY_MULT: [0.6, 1, 1.6, 3, 8],
  QUALITY_BUMP_PER_L: 0.04, RICH_COMPOST_BUMP: 0.10,
  HARVEST_WINDOW_FRAC: 0.2, HARVEST_WINDOW_MIN: 180,
  AFFIX_CHANCE: 0.25, LUCKY_CHARM_AFFIX: 0.35, COMBO_CHANCE: 0.10, MAX_AFFIXES: 2, AFFIX_CAP: 1.5,
  WEIGHT_B_PER_POINT: 0.03, WEIGHT_NOISE_SD: 0.25, BASE_W0: 0.2,
  NFT_CAP_PER_LINE_PER_SEASON: { Mythic: 10, Legendary: 50 },
  SHOWCASE_MINT_PER_DAY: 1,
};
```

---

## 8. สิ่งที่ยังเปิดอยู่ [OPEN]

1. ลดโอกาส Legendary/Mythic ในเกม (0.25% / 0.04%) หรือคงเดิม
2. Steam: ไม่ลง หรือทำเวอร์ชันไม่มีคริปโต
3. ใบอนุญาตตลาด NFT (ปรึกษาทนาย)
4. ตัวเลข Block 4 ทั้งหมด (ภาษี, ค่า mint, ส่วนแบ่งโฉนด, เกณฑ์เงินเฟ้อ, เรท AMM, เพดานซื้อเมล็ดต่อวัน) → ต้องจำลองเศรษฐกิจ Gold 12 สัปดาห์ที่ 250 ผู้เล่นก่อน
5. โมเดลสร้างภาพ (ทดสอบ RD Fast / RD Pro / PixelLab 20 สาย)

---

## 9. Invariants / Acceptance tests (ต้องผ่านเสมอ)

| Test | คาดหวัง |
|---|---|
| ผสม Apple × Peach ซ้ำ 4,000 ครั้ง (ลบสูตรก่อนแต่ละครั้ง) นับเฉพาะครั้งที่เกิดสายใหม่ | ทรง Droop ≈ 25% |
| ผสม Moon Lychee × Lemon 2,000 ครั้ง | หน้าตาลูกไม่ตรงกับ genotype ของสาย = **0 ครั้ง** |
| คู่ที่ยังไม่มีสูตร 4,000 ครั้ง | เกิดสายใหม่ ≈ 40% |
| คู่ที่มีสูตรแล้ว 1,000 ครั้ง | ได้สายตามสูตร = 100% |
| Apple (μV=5, h²=0.7) พ่อแม่ V=9 ทั้งคู่ 4,000 ครั้ง | ค่าเฉลี่ย V ลูก ≈ 7.8 |
| ทุกสาย | มีชื่อ 1 ชื่อ, First Finder ≤ 1 คน, โฉนด ≤ 1 ใบ |
| ต้นในสายเดียวกันที่ trait ต่างกัน | ชื่อสายเดียวกัน (trait เป็นป้าย ไม่ใช่ชื่อใหม่) |
| เมล็ดพื้นฐาน | จำนวนไม่ลดหลังปลูกหรือผสม |
| ต้นที่ T = 30 นาที | ช่วงเก็บดี = 180 นาที |
| Codex | นับเฉพาะ Line |
| NFT ผลโชว์ต่อสายต่อฤดูกาล | Mythic ≤ 10, Legendary ≤ 50 |
| ของจาก Lootbox | mint ไม่ได้ |

---

## 10. แหล่งอ้างอิง

- สเปก Block 1–2: https://claude.ai/artifact/SyiwtawWtSmtnYuy57UrwV
- แนวทาง Block 3–4: https://claude.ai/artifact/8wa2TPcGpGvW3zzJMMtdEC
- เดโม Block 1–2 (อ้างอิงโค้ดที่ผ่าน test แล้ว): https://claude.ai/artifact/U4hmtzNFPGFsPZAGBpvCoF
