# SpCas9 Conformational Atlas

An interactive, static 3D molecular state machine for exploring the seven cryo-EM and X-ray crystal conformational states of *Streptococcus pyogenes* Cas9 (SpCas9), quaternion **slerp** interpolation of the HNH nuclease domain, and 1D DNA facilitated-diffusion scanning with `5'-NGG-3'` PAM pausing.

## Implementation Overview

- **Pure Static Web App**: React 19 + TypeScript + Vite + Three.js (`MeshPhysicalMaterial`, procedural studio `RoomEnvironment`, procedural cryo-EM bump textures, and zero external API keys).
- **Quaternion Slerp Kinematics**: Domain orientations are stored as unit quaternions `[x, y, z, w]` in `public/data/states.json` relative to the `4UN3` PAM-recognition reference frame. Scrubbing between `4UN3` (checkpoint) and `6O0Y` (postcatalytic) performs shortest-path spherical linear interpolation (`slerp`) so the HNH domain swings ~34 Å and rotates ~140° counter-clockwise across the flexible L1/L2 linkers without gimbal lock.
- **1D Target-Search Slide Simulation**: A decoupled kinematic state machine (`src/core/SlideSim.ts`) slides the double-stranded DNA duplex along its helical axis and automatically detects and locks onto the `5'-NGG-3'` PAM motif (`5'-TGG-3'` on the non-target strand at `bp = 0..+2`).
- **Offline Ready**: `public/data/states.json` is committed as a deterministic fallback and cached alongside any fetched PDB structures in `public/pdb/` via a lightweight production service worker (`public/sw.js`).

> **Scientific Modeling Note**: The live browser viewer renders stylized procedural atomic-density/ribbon models driven by curated rigid-body quaternions in `public/data/states.json` (with `6O0X` interpolated along the path for smooth scrubbing, whereas in the raw cryo-EM structure HNH stays parked before the rapid ~34 Å swing to `6O0Y`). To compute per-domain Kabsch superposition directly from RCSB coordinates, run `scripts/fetch_pdb.py` followed by `scripts/build_states.py`.

## Domain Residue Ranges (SpCas9, Canonical)

Canonical non-overlapping boundaries follow Nishimasu et al. (*Cell*, 2014) and Chen et al. (*Nature*, 2017):

| Domain | Residue Ranges (SpCas9) | Structural / Functional Role |
| :--- | :--- | :--- |
| **RuvC** | `1–59`, `718–769`, `909–1098` | RNase-H fold scaffold & two-metal nuclease cleaving the non-target strand (`Asp10`, `Glu762`, `His983`, `Asp986`) |
| **Bridge Helix (BH)** | `60–93` | Arginine-rich helix ordering the sgRNA seed sequence |
| **REC1** | `94–179`, `308–496` | Recognition lobe scaffold flanking the central RNA:DNA channel (`Glu110`, `Arg115`, `Tyr128`, `Arg403`) |
| **REC2** | `180–307` | Flexible lobe arm that swings outward during R-loop formation (becomes disordered in `6O0Y`) |
| **REC3** | `497–713` | Allosteric gatekeeper sensing PAM-distal duplex complementarity (`Asn497`, `Arg661`, `Asn692`, `Gln695`) |
| **HNH** | `775–908` | Mobile single-metal ββα-metal endonuclease cleaving the target DNA strand (`Asp839`, `His840`, `Asn863`) |
| **PI (PAM-Interacting)** | `1099–1368` | C-terminal domain reading the `5'-NGG-3'` PAM on the non-target strand (`Arg1333`, `Arg1335`) |

> **Linker Note**: Residues `770–774` and the `908/909` boundary form the flexible L1/L2 hinge linkers connecting HNH to the RuvC scaffold.

## Reference PDB Structures

| Index | PDB ID | State | Method & Resolution | Primary Reference |
| :---: | :---: | :--- | :--- | :--- |
| 1 | `4CMQ` | Apo SpCas9 (with Mn²⁺) | X-ray, 3.09 Å | Jinek et al., *Science* (2014) |
| 2 | `4ZT0` | SpCas9–sgRNA Binary | X-ray, 2.90 Å | Jiang et al., *Science* (2015) |
| 3 | `4UN3` | PAM-Recognized Checkpoint | X-ray, 2.59 Å | Anders et al., *Nature* (2014) |
| 4 | `5F9R` | Complete R-Loop Complex | X-ray, 3.40 Å | Jiang et al., *Science* (2016) |
| 5 | `6O0X` | Precatalytic Checkpoint (EMD-0583) | Cryo-EM, 3.28 Å | Zhu et al., *NSMB* (2019) |
| 6 | `6O0Y` | Postcatalytic Active State (EMD-0584) | Cryo-EM, 3.30 Å | Zhu et al., *NSMB* (2019) |
| 7 | `6O0Z` | Post-Cleavage Product (EMD-0585) | Cryo-EM, 3.30 Å | Zhu et al., *NSMB* (2019) |

## Keyboard Shortcuts

- `1`–`7` — Jump directly to PDB state `4CMQ`–`6O0Z`
- `Space` — Play / pause conformational cycle
- `←` / `→` — Step backward / forward along the cycle
- `S` — Toggle 1D DNA slide simulation (pauses automatically on PAM)
- `C` — Toggle HNH active-site camera focus
- `V` — Cycle representation (Hybrid / Surface / Ribbons)
- `L` — Toggle Domain Legend & Inspector drawer
- `R` — Reset camera view
- `H` — Collapse / expand bottom control dock
- `?` — Open scientific basis & shortcuts modal
- `Esc` — Close open drawer/modal

## Data Pipeline (Optional Refresh)

```bash
# Download the 7 reference PDB files from RCSB (cached in public/pdb/)
python scripts/fetch_pdb.py --out public/pdb

# Align domains & recompute unit quaternions (BioPython optional; graceful fallback)
python scripts/build_states.py --pdb-dir public/pdb --out public/data/states.json

# Run unit tests (quaternion slerp, state machine, slide PAM lock, domain registry)
npx tsx --test src/core/core.test.ts
```

## Development & Build

```bash
npm install
npm run dev      # local development server
npm run build    # production static build in dist/
```

GitHub Pages deployment is automated on push to `main` via `.github/workflows/deploy.yml`.

---

## خلاصه فارسی (Persian Summary)

**اطلس تغییرات ساختاری SpCas9** یک شبیه‌ساز سه‌بعدی تعاملی و تماماً استاتیک (بدون نیاز به سرور یا کلید API) برای نمایش چرخه تغییر شکل پروتئین *Streptococcus pyogenes* Cas9 در هفت ساختار کریستالوگرافی و کرایو-EM (به‌ترتیب `4CMQ`، `4ZT0`، `4UN3`، `5F9R`، `6O0X`، `6O0Y` و `6O0Z`) است.

- **درون‌یابی کواترنیون (Quaternion Slerp):** جابه‌جایی حدود ۳۴ آنگسترومی و چرخش حدود **۱۴۰ درجه‌ای** دامنه نوکلئاز **HNH** (پادساعتگرد) بین حالت ایست بازرسی (`4UN3`) و حالت فعال پساکاتالیتیک (`6O0Y`) با درون‌یابی کروی کواترنیون به‌صورت روان و بدون قفل‌شدگی گیمبال (Gimbal Lock) نمایش داده می‌شود.
- **مرزهای استاندارد دامنه‌ها:** بازه اسیدهای آمینه دامنه‌های `RuvC`، `BH`، `REC1`، `REC2`، `REC3`، `HNH` و `PI` مطابق مقالات مرجع Nishimasu (2014) و Chen (2017) و بدون هم‌پوشانی تنظیم شده‌اند.
- **شبیه‌سازی لغزش یک‌بعدی روی DNA:** با فعال‌سازی حالت لغزش (`Slide` یا کلید `S`)، مولکول DNA در امتداد محور خود حرکت کرده و به‌محض رسیدن به توالی **PAM (`5'-TGG-3'` روی رشته غیرهدف / NTS)** به‌طور خودکار متوقف و قفل می‌شود؛ محل برش دو‌رشته‌ای نیز ۳ جفت‌باز بالادست PAM (`−3/−4`) است.
- **نکته مدل‌سازی:** نمایشگر سه‌بعدی وب از مدل‌های رویه‌ای (stylized) همراه با کواترنیون‌های منتخب در `public/data/states.json` استفاده می‌کند و برای هم‌ترازی مستقیم با مختصات اتمی RCSB PDB می‌توان اسکریپت‌های `scripts/fetch_pdb.py` و `scripts/build_states.py` را اجرا کرد.

