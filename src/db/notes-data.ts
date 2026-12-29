export interface StudyNoteItem {
  id: number;
  subject: "Physics" | "Chemistry" | "Mathematics";
  unit: string;
  title: string;
  chapters: string;
  pages: number;
  drive_file_id: string;
  pdf_url: string;
}

export const STUDY_NOTES_DATA: StudyNoteItem[] = [
  {
    "id": 1,
    "subject": "Physics",
    "unit": "Class XI",
    "title": "Physics Notes 1",
    "chapters": "Units and Dimensions, Errors, Vectors, Basic Maths for Physics, Kinematics, Projectile Motion, Relative Motion, Newton's Laws of Motion, Friction",
    "pages": 227,
    "drive_file_id": "1dWJFLpZFYiw1r9Dq9zZexZRt4XBWIJf0",
    "pdf_url": "https://drive.google.com/file/d/1dWJFLpZFYiw1r9Dq9zZexZRt4XBWIJf0/view"
  },
  {
    "id": 2,
    "subject": "Physics",
    "unit": "Class XI",
    "title": "Physics Notes 2",
    "chapters": "Circular Motion, Work, Energy and Power, Vertical Circular Motion, Spring-Block Systems, Centre of Mass, Conservation of Momentum, Collisions",
    "pages": 189,
    "drive_file_id": "1qthesWXoY6onytLc1qbyq9IbxM4xfURt",
    "pdf_url": "https://drive.google.com/file/d/1qthesWXoY6onytLc1qbyq9IbxM4xfURt/view"
  },
  {
    "id": 3,
    "subject": "Physics",
    "unit": "Class XI",
    "title": "Physics Notes 3",
    "chapters": "Rotational Motion (Torque, Moment of Inertia, Angular Momentum, Rolling), Elasticity, Calorimetry, Thermal Expansion, Heat Transfer, Kinetic Theory of Gases",
    "pages": 196,
    "drive_file_id": "1qMt2WoYyE50VtAftHA0EAMIMWwor2FAk",
    "pdf_url": "https://drive.google.com/file/d/1qMt2WoYyE50VtAftHA0EAMIMWwor2FAk/view"
  },
  {
    "id": 4,
    "subject": "Physics",
    "unit": "Class XI",
    "title": "Physics Notes 4",
    "chapters": "Thermodynamics, Simple Harmonic Motion, Waves on a String, Sound Waves (Organ Pipes, Beats, Doppler Effect), Fluid Mechanics",
    "pages": 192,
    "drive_file_id": "1J45R2-FGx1TDanyogfHEu0reGr1IVpTH",
    "pdf_url": "https://drive.google.com/file/d/1J45R2-FGx1TDanyogfHEu0reGr1IVpTH/view"
  },
  {
    "id": 5,
    "subject": "Physics",
    "unit": "Class XII",
    "title": "Physics Notes 1",
    "chapters": "Electrostatics (Coulomb's Law, Electric Field, Gauss's Law, Potential, Dipole, Conductors), Gravitation, Current Electricity (Drift Velocity, Kirchhoff's Laws, Wheatstone Bridge)",
    "pages": 254,
    "drive_file_id": "1LGur17f8zBhglHUks3xI9l_XMy5t1SFF",
    "pdf_url": "https://drive.google.com/file/d/1LGur17f8zBhglHUks3xI9l_XMy5t1SFF/view"
  },
  {
    "id": 6,
    "subject": "Physics",
    "unit": "Class XII",
    "title": "Physics Notes 2",
    "chapters": "Meter Bridge, Capacitors, RC Circuits, Magnetic Effects of Current, Electromagnetic Induction, Alternating Current, Modern Physics (Atoms, X-Rays, Nuclei, Photoelectric Effect, Matter Waves)",
    "pages": 250,
    "drive_file_id": "12nyRaPSsmSr-2fqzwa8Nwf0xCcl4SCPG",
    "pdf_url": "https://drive.google.com/file/d/12nyRaPSsmSr-2fqzwa8Nwf0xCcl4SCPG/view"
  },
  {
    "id": 7,
    "subject": "Physics",
    "unit": "Class XII",
    "title": "Physics Notes 3",
    "chapters": "Optics: Reflection, Refraction, Lenses, Prism, Interference and Young's Double Slit Experiment",
    "pages": 140,
    "drive_file_id": "1O25gwAbbvZs6AHn5YBvWpGrak2ISrbuI",
    "pdf_url": "https://drive.google.com/file/d/1O25gwAbbvZs6AHn5YBvWpGrak2ISrbuI/view"
  },
  {
    "id": 8,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Inorganic Chemistry Notes",
    "chapters": "Inorganic Chemistry: Chemical Bonding (back bonding, hybridisation), Compounds of s-Block Elements, Coordination Compounds (ligands, isomerism, crystal field theory, colour), Metallurgy, Salt Analysis, p-Block Elements",
    "pages": 286,
    "drive_file_id": "1pYRjnugrcu3OfBYP0grYseCIMynKg33K",
    "pdf_url": "https://drive.google.com/file/d/1pYRjnugrcu3OfBYP0grYseCIMynKg33K/view"
  },
  {
    "id": 9,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Organic Chemistry Notes (Part 1)",
    "chapters": "Organic Chemistry: Classification, IUPAC Nomenclature, General Organic Chemistry (inductive effect, resonance, hyperconjugation, aromaticity, acid and base strength), Isomerism and Stereochemistry",
    "pages": 264,
    "drive_file_id": "1lMSGnLuPiRt3jDfiVFxvcz_GzTWXoe1m",
    "pdf_url": "https://drive.google.com/file/d/1lMSGnLuPiRt3jDfiVFxvcz_GzTWXoe1m/view"
  },
  {
    "id": 10,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Organic Chemistry Notes (Part 2)",
    "chapters": "Organic Chemistry: Reaction Mechanisms, Free Radical Reactions, Alkanes, Alkenes and Alkynes, Carbocation Rearrangements, Grignard Reagents, Substitution Reactions, Alcohols, Ethers and Carboxylic Acids",
    "pages": 161,
    "drive_file_id": "186Nxi7O6wHKgwRZaste7MX4GAklth7vs",
    "pdf_url": "https://drive.google.com/file/d/186Nxi7O6wHKgwRZaste7MX4GAklth7vs/view"
  },
  {
    "id": 11,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Physical Chemistry Notes (Part 1)",
    "chapters": "Physical Chemistry: Solutions and Colligative Properties, Ionic Equilibrium (pH, buffers, solubility product), Electrochemistry, Solid State",
    "pages": 151,
    "drive_file_id": "1KL8txozNnBbAP8HFs1bx31S3mzXCG0yo",
    "pdf_url": "https://drive.google.com/file/d/1KL8txozNnBbAP8HFs1bx31S3mzXCG0yo/view"
  },
  {
    "id": 12,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Physical Chemistry Notes (Part 2)",
    "chapters": "Physical Chemistry: Mole Concept, Concentration Terms, Gaseous State, Atomic Structure, Chemical Equilibrium",
    "pages": 269,
    "drive_file_id": "1fxY10hhrcDPO68wkEYarG_VQVOHxebK9",
    "pdf_url": "https://drive.google.com/file/d/1fxY10hhrcDPO68wkEYarG_VQVOHxebK9/view"
  },
  {
    "id": 13,
    "subject": "Chemistry",
    "unit": "Class XI/XII",
    "title": "Physical Chemistry Notes (Part 3)",
    "chapters": "Physical Chemistry: Redox Reactions and Equivalent Concept, Surface Chemistry, Chemical Kinetics, Thermodynamics, Thermochemistry",
    "pages": 258,
    "drive_file_id": "1yPaukDpOqW1lvV5Oc6fZsTUGHvispp0P",
    "pdf_url": "https://drive.google.com/file/d/1yPaukDpOqW1lvV5Oc6fZsTUGHvispp0P/view"
  },
  {
    "id": 14,
    "subject": "Mathematics",
    "unit": "Basics (used in every unit)",
    "title": "Number System and Logarithms",
    "chapters": "Number System and Logarithms",
    "pages": 31,
    "drive_file_id": "1_aLnjFzR2QxEiwI3pv27cvVj-Fm6nDrc",
    "pdf_url": "https://drive.google.com/file/d/1_aLnjFzR2QxEiwI3pv27cvVj-Fm6nDrc/view"
  },
  {
    "id": 15,
    "subject": "Mathematics",
    "unit": "Unit 1: Sets, Relations and Functions",
    "title": "Relations and Functions",
    "chapters": "Relations and Functions",
    "pages": 43,
    "drive_file_id": "1HsNNXhygw5T0Bb3gt5ShECxrU_r4JxKc",
    "pdf_url": "https://drive.google.com/file/d/1HsNNXhygw5T0Bb3gt5ShECxrU_r4JxKc/view"
  },
  {
    "id": 16,
    "subject": "Mathematics",
    "unit": "Unit 2: Complex Numbers and Quadratic Equations",
    "title": "Quadratic Equations",
    "chapters": "Quadratic Equations",
    "pages": 64,
    "drive_file_id": "1vIAWpnFSZOeFYoLF0thG2BtsMlTMidGo",
    "pdf_url": "https://drive.google.com/file/d/1vIAWpnFSZOeFYoLF0thG2BtsMlTMidGo/view"
  },
  {
    "id": 17,
    "subject": "Mathematics",
    "unit": "Unit 2: Complex Numbers and Quadratic Equations",
    "title": "Complex Numbers",
    "chapters": "Complex Numbers",
    "pages": 52,
    "drive_file_id": "1Z6uJwi_gf-4vr8iLIC1vw_X0kjQ9RThq",
    "pdf_url": "https://drive.google.com/file/d/1Z6uJwi_gf-4vr8iLIC1vw_X0kjQ9RThq/view"
  },
  {
    "id": 18,
    "subject": "Mathematics",
    "unit": "Unit 3: Matrices and Determinants",
    "title": "Matrices",
    "chapters": "Matrices",
    "pages": 37,
    "drive_file_id": "1QcbUu-LQpmtj-OACwPUqeLpxZmHcwfBr",
    "pdf_url": "https://drive.google.com/file/d/1QcbUu-LQpmtj-OACwPUqeLpxZmHcwfBr/view"
  },
  {
    "id": 19,
    "subject": "Mathematics",
    "unit": "Unit 3: Matrices and Determinants",
    "title": "Determinants",
    "chapters": "Determinants",
    "pages": 21,
    "drive_file_id": "1yrvwmxyC-II9LetoxhR4lNY3CAvBatqP",
    "pdf_url": "https://drive.google.com/file/d/1yrvwmxyC-II9LetoxhR4lNY3CAvBatqP/view"
  },
  {
    "id": 20,
    "subject": "Mathematics",
    "unit": "Unit 4: Permutations and Combinations",
    "title": "Permutations and Combinations",
    "chapters": "Permutations and Combinations",
    "pages": 45,
    "drive_file_id": "1CTKrrOk_PAMRyG9Atr3iYgqxZpYCm0Rb",
    "pdf_url": "https://drive.google.com/file/d/1CTKrrOk_PAMRyG9Atr3iYgqxZpYCm0Rb/view"
  },
  {
    "id": 21,
    "subject": "Mathematics",
    "unit": "Unit 5: Binomial Theorem",
    "title": "Binomial Theorem",
    "chapters": "Binomial Theorem",
    "pages": 23,
    "drive_file_id": "1AIFwty7lDQ5ZTcZ0T1t5E43ng3k3_l2y",
    "pdf_url": "https://drive.google.com/file/d/1AIFwty7lDQ5ZTcZ0T1t5E43ng3k3_l2y/view"
  },
  {
    "id": 22,
    "subject": "Mathematics",
    "unit": "Unit 6: Sequence and Series",
    "title": "Sequences and Progressions",
    "chapters": "Sequences and Progressions",
    "pages": 51,
    "drive_file_id": "1qhzBxfNQxnaabLewFnVEZ4wETnj7HYl1",
    "pdf_url": "https://drive.google.com/file/d/1qhzBxfNQxnaabLewFnVEZ4wETnj7HYl1/view"
  },
  {
    "id": 23,
    "subject": "Mathematics",
    "unit": "Unit 7: Limit, Continuity and Differentiability",
    "title": "Limits",
    "chapters": "Limits",
    "pages": 47,
    "drive_file_id": "1psnwqWEnSaMYskxWykvpkamZbYT_v02n",
    "pdf_url": "https://drive.google.com/file/d/1psnwqWEnSaMYskxWykvpkamZbYT_v02n/view"
  },
  {
    "id": 24,
    "subject": "Mathematics",
    "unit": "Unit 7: Limit, Continuity and Differentiability",
    "title": "Continuity and Differentiability",
    "chapters": "Continuity and Differentiability",
    "pages": 43,
    "drive_file_id": "1jmBzmykUOiqCDzZrkqVJdqJ6aouEG_-v",
    "pdf_url": "https://drive.google.com/file/d/1jmBzmykUOiqCDzZrkqVJdqJ6aouEG_-v/view"
  },
  {
    "id": 25,
    "subject": "Mathematics",
    "unit": "Unit 7: Limit, Continuity and Differentiability",
    "title": "Applications of Derivatives",
    "chapters": "Applications of Derivatives",
    "pages": 71,
    "drive_file_id": "1cLzntHi4UHYZA1yTrWH7UVBKoxAI43Sk",
    "pdf_url": "https://drive.google.com/file/d/1cLzntHi4UHYZA1yTrWH7UVBKoxAI43Sk/view"
  },
  {
    "id": 26,
    "subject": "Mathematics",
    "unit": "Unit 8: Integral Calculus",
    "title": "Indefinite Integration",
    "chapters": "Indefinite Integration",
    "pages": 75,
    "drive_file_id": "1KMLw9KJDDtsLVEeYckWcCigMV6l8y4ZW",
    "pdf_url": "https://drive.google.com/file/d/1KMLw9KJDDtsLVEeYckWcCigMV6l8y4ZW/view"
  },
  {
    "id": 27,
    "subject": "Mathematics",
    "unit": "Unit 8: Integral Calculus",
    "title": "Definite Integration",
    "chapters": "Definite Integration",
    "pages": 78,
    "drive_file_id": "1DDsG1ouLVzbhyU0knqOnRru-l8e58lt-",
    "pdf_url": "https://drive.google.com/file/d/1DDsG1ouLVzbhyU0knqOnRru-l8e58lt-/view"
  },
  {
    "id": 28,
    "subject": "Mathematics",
    "unit": "Unit 8: Integral Calculus",
    "title": "Area Under the Curve",
    "chapters": "Area Under the Curve",
    "pages": 33,
    "drive_file_id": "1CUHw8Z8x9ubekwP0swPOaV1N95oNY4ts",
    "pdf_url": "https://drive.google.com/file/d/1CUHw8Z8x9ubekwP0swPOaV1N95oNY4ts/view"
  },
  {
    "id": 29,
    "subject": "Mathematics",
    "unit": "Unit 9: Differential Equations",
    "title": "Differential Equations",
    "chapters": "Differential Equations",
    "pages": 35,
    "drive_file_id": "1bJtgS0lZcniviblZpMxAPj3dSYPzCfKe",
    "pdf_url": "https://drive.google.com/file/d/1bJtgS0lZcniviblZpMxAPj3dSYPzCfKe/view"
  },
  {
    "id": 30,
    "subject": "Mathematics",
    "unit": "Unit 10: Coordinate Geometry",
    "title": "Straight Lines",
    "chapters": "Straight Lines",
    "pages": 50,
    "drive_file_id": "1OvfcI9cOOSwjx7MLcbflLADJ-7KUTpgw",
    "pdf_url": "https://drive.google.com/file/d/1OvfcI9cOOSwjx7MLcbflLADJ-7KUTpgw/view"
  },
  {
    "id": 31,
    "subject": "Mathematics",
    "unit": "Unit 10: Coordinate Geometry",
    "title": "Circles",
    "chapters": "Circles",
    "pages": 52,
    "drive_file_id": "1UEy6O_LtJaWL3GqsodxQ3OxjI1cKUGlf",
    "pdf_url": "https://drive.google.com/file/d/1UEy6O_LtJaWL3GqsodxQ3OxjI1cKUGlf/view"
  },
  {
    "id": 32,
    "subject": "Mathematics",
    "unit": "Unit 10: Coordinate Geometry",
    "title": "Parabola",
    "chapters": "Parabola",
    "pages": 33,
    "drive_file_id": "1w6Wz7e46UwGtInpgeP1-9zkqz8Rw7B17",
    "pdf_url": "https://drive.google.com/file/d/1w6Wz7e46UwGtInpgeP1-9zkqz8Rw7B17/view"
  },
  {
    "id": 33,
    "subject": "Mathematics",
    "unit": "Unit 10: Coordinate Geometry",
    "title": "Ellipse",
    "chapters": "Ellipse",
    "pages": 25,
    "drive_file_id": "1HeU_0SJY_QlMoTTh6gwWgOpZ73dPWk9Q",
    "pdf_url": "https://drive.google.com/file/d/1HeU_0SJY_QlMoTTh6gwWgOpZ73dPWk9Q/view"
  },
  {
    "id": 34,
    "subject": "Mathematics",
    "unit": "Unit 10: Coordinate Geometry",
    "title": "Hyperbola",
    "chapters": "Hyperbola",
    "pages": 29,
    "drive_file_id": "1DvSpwlOhqnwVhlREA1Gs8dQFFIyLoTK7",
    "pdf_url": "https://drive.google.com/file/d/1DvSpwlOhqnwVhlREA1Gs8dQFFIyLoTK7/view"
  },
  {
    "id": 35,
    "subject": "Mathematics",
    "unit": "Unit 11 and Unit 13: 3D Geometry and Probability",
    "title": "Probability and 3D Geometry (1 combined file)",
    "chapters": "Probability and 3D Geometry (1 combined file)",
    "pages": 70,
    "drive_file_id": "1UlV40kvUDaUY4bz6yjNF_Sw-KcQmt2WQ",
    "pdf_url": "https://drive.google.com/file/d/1UlV40kvUDaUY4bz6yjNF_Sw-KcQmt2WQ/view"
  },
  {
    "id": 36,
    "subject": "Mathematics",
    "unit": "Unit 12: Vector Algebra",
    "title": "Vectors",
    "chapters": "Vectors",
    "pages": 64,
    "drive_file_id": "1Qjiu3HY3gOFMA52JFSxfBvX2_V3QV_D3",
    "pdf_url": "https://drive.google.com/file/d/1Qjiu3HY3gOFMA52JFSxfBvX2_V3QV_D3/view"
  },
  {
    "id": 37,
    "subject": "Mathematics",
    "unit": "Unit 14: Trigonometry",
    "title": "Trigonometric Ratios and Identities",
    "chapters": "Trigonometric Ratios and Identities",
    "pages": 66,
    "drive_file_id": "1cMbgGUn1hJO2szxCFiOFMHDvATUs0TPC",
    "pdf_url": "https://drive.google.com/file/d/1cMbgGUn1hJO2szxCFiOFMHDvATUs0TPC/view"
  },
  {
    "id": 38,
    "subject": "Mathematics",
    "unit": "Unit 14: Trigonometry",
    "title": "Inverse Trigonometric Functions",
    "chapters": "Inverse Trigonometric Functions",
    "pages": 25,
    "drive_file_id": "1OY2h_-yTZqJzQQgSnahWUzzXjqmG1Eob",
    "pdf_url": "https://drive.google.com/file/d/1OY2h_-yTZqJzQQgSnahWUzzXjqmG1Eob/view"
  },
  {
    "id": 39,
    "subject": "Mathematics",
    "unit": "Unit 14: Trigonometry",
    "title": "Trigonometric Equations",
    "chapters": "Trigonometric Equations",
    "pages": 20,
    "drive_file_id": "17eY5ZRekhMPgqL0hmuwF_jUXdi2VeRZa",
    "pdf_url": "https://drive.google.com/file/d/17eY5ZRekhMPgqL0hmuwF_jUXdi2VeRZa/view"
  }
];
