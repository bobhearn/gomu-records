# Migration report

77 athletes, 446 marks.

- DOB conflict for **Biondic, Erlinda**: 1940-02-26 vs 1940-01-16 (6 Days Women)
- DOB conflict for **Bózo, Pál**: 1939-08-16 vs 1939-08-03 (6 Days Men)
- Name typo 'Wen-Yan, Tsai' at 4000 Kilometers Women row 7 (treated as Tsai, Wen-Ya)
- Name typo 'Wen-Yan, Tsai' at 5000 Kilometers Women row 7 (treated as Tsai, Wen-Ya)
- Stated age 40 ≠ computed age 39 for Eckert, Megan in the non-standard sheet (check DOB)
- DOB conflict for **Eckert, Megan**: 1986-08-11 vs 1986-11-08 (Non-standard) — looks like day/month swapped
- DOB conflict for **Rex, Stine**: 1979-06-08 vs 1979-08-06 (Non-standard) — looks like day/month swapped
- Stated age 43 ≠ computed age 42 for Mairer, Surasa Paula in the non-standard sheet (check DOB)
- DOB conflict for **Mairer, Paula (Surasa)**: 1959-03-06 vs 1959-06-03 (Non-standard) — looks like day/month swapped
- Stated age 38 ≠ computed age 37 for Zaborskii, Ivan in the non-standard sheet (check DOB)
- DOB conflict for **Zaborskii, Ivan**: 1987-05-06 vs 1987-06-05 (Non-standard) — looks like day/month swapped
- Could not parse dates '???' 1991.0 at Non-standard row 189 (Barwick, Sandra, ns-1900km)
-   → used 1991-09-16–1991-09-27 from Non-standard row 15 instead

## Corrections applied (4 Dec 2026)

- 48h W75 Sandra Brown: 247.341 → 247.301 km (IAU value)
- 6-day W40 Camille Herron: 901.754 → 901.768 km (IAU value)
- Ursula Dinges DOB: 16 Jan 1940 → 14 Apr 1940 (IAU and DUV)
- Erlinda Biondic DOB 26 Feb 1940, Pál Bózo DOB 16 Aug 1939 (IAU and DUV)
- Day/month swaps in the non-standard sheet (Eckert, Rex, Mairer, Zaborskii): standard-sheet dates used, which match DUV
- Sue Ellen Trapp DOB kept at 3 Mar 1946 (agrees with IAU; DUV has 3 Apr)
- Names: "Tsai, Wen-Ya" (family name first; "Wen-Yan" typo removed), "Maráz, Zsuzsanna", "Prückner, Jaroslav" (DUV spelling)
- Taiwan country code TWN → TPE (as IAU uses)
- Sandra Barwick 1900 km mark: dates 16 Sep – 2 Oct 1991 (from elapsed time 16d 01:34:36)
- Ages are computed from DOB, which removes the sheet's age errors (Mairer, Zaborskii)
- Each distance mark is stored in the unit it was measured in (50 marks in miles); the other unit is converted and rounded down to 3 places. Where the sheet had both values typed, the measured unit was inferred from which value is the rounded-down conversion of the other
- Troxel 48h M65 (pending): 344.303 km, as DUV gives it (the sheet's 213.93 mi was wrong)
- Tsai's 3100-mile splits (2023) are all whole laps of 0.548406 mi (882.574 m). Where the sheet's km and mi disagreed, the lap count shows which was wrong: 19, 20 and 26 days — the miles are right (2329, 2449 and 3181 laps), the km were wrong; 38 days — the km are right (4678 laps), the miles were wrong. Aalto's 2015 splits are whole laps of 0.5488 mi
