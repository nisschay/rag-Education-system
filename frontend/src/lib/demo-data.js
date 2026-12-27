// Course notes and answers written for the demo. Each passage is [file, label, text].
export const DEMO_COURSES = [
  {
    id: 1,
    name: 'Cell Biology',
    description: 'First-year notes on how cells make energy and proteins',
    passages: [
      ['Cellular respiration.pdf', 'page 2', 'Glycolysis takes place in the cytoplasm and does not need oxygen. One glucose molecule is split into two pyruvate molecules, with a net gain of 2 ATP and 2 NADH.'],
      ['Cellular respiration.pdf', 'page 4', 'The Krebs cycle runs in the mitochondrial matrix. For each glucose it produces 2 ATP, 6 NADH and 2 FADH2, and releases carbon dioxide as waste.'],
      ['Cellular respiration.pdf', 'page 6', 'The electron transport chain sits in the inner mitochondrial membrane. NADH and FADH2 hand over electrons, protons are pumped across the membrane, and ATP synthase uses their return flow to make most of the ATP, about 26 to 28 per glucose. Oxygen is the final electron acceptor and becomes water.'],
      ['Protein synthesis.pptx', 'slide 3', 'Transcription happens in the nucleus. RNA polymerase reads the template strand of DNA and builds a complementary messenger RNA, with uracil in place of thymine.'],
      ['Protein synthesis.pptx', 'slide 7', 'Translation happens at the ribosome. Transfer RNAs match their anticodons to codons on the messenger RNA, and each one adds its amino acid to the growing protein chain.'],
      ['Protein synthesis.pptx', 'slide 9', 'Translation begins at the start codon AUG, which codes for methionine, and ends when the ribosome reaches a stop codon: UAA, UAG or UGA.'],
    ],
    answers: [
      {
        question: 'Where does most of the ATP come from?',
        answer: 'Most of it comes from the **electron transport chain** in the inner mitochondrial membrane, which makes about 26 to 28 ATP per glucose [3].\n\nThe earlier stages make far less directly:\n\n| Stage | Where | ATP per glucose |\n|---|---|---|\n| Glycolysis | Cytoplasm | 2 [1] |\n| Krebs cycle | Mitochondrial matrix | 2 [2] |\n| Electron transport chain | Inner membrane | 26 to 28 [3] |\n\nTheir main job is to load NADH and FADH2 with electrons, which the chain then uses [2][3].',
        sources: [0, 1, 2],
      },
      {
        question: 'What is the difference between transcription and translation?',
        answer: '**Transcription** copies a gene into messenger RNA. It happens in the nucleus, where RNA polymerase reads the DNA template strand [1].\n\n**Translation** turns that messenger RNA into a protein. It happens at the ribosome, where transfer RNAs match codons and add amino acids one by one [2].\n\nIn short: DNA to RNA, then RNA to protein.',
        sources: [3, 4],
      },
      {
        question: 'Why do cells need oxygen?',
        answer: 'Oxygen is the **final electron acceptor** of the electron transport chain, where it becomes water [1]. Without it, electrons have nowhere to go and the chain stops, along with most ATP production.\n\nGlycolysis can continue because it does not need oxygen, but it nets only 2 ATP per glucose [2].',
        sources: [2, 0],
      },
    ],
  },
  {
    id: 2,
    name: 'Linear Algebra',
    description: 'Lecture notes on matrices and eigenvalues',
    passages: [
      ['Lecture 5 - Determinants.pdf', 'page 1', 'The determinant of a 2 by 2 matrix with rows (a, b) and (c, d) is ad - bc. A square matrix is invertible exactly when its determinant is not zero.'],
      ['Lecture 5 - Determinants.pdf', 'page 3', 'The absolute value of the determinant is the factor by which the matrix scales area in two dimensions or volume in three. A negative sign means the orientation is flipped.'],
      ['Lecture 8 - Eigenvalues.pdf', 'page 2', 'An eigenvector of a square matrix A is a nonzero vector v whose direction A does not change: Av = λv. The scalar λ is its eigenvalue.'],
      ['Lecture 8 - Eigenvalues.pdf', 'page 3', 'To find eigenvalues, solve the characteristic equation det(A - λI) = 0. For each eigenvalue, solve (A - λI)v = 0 to find its eigenvectors.'],
      ['Lecture 8 - Eigenvalues.pdf', 'page 5', 'A matrix with n linearly independent eigenvectors can be diagonalized as A = PDP⁻¹, where the columns of P are eigenvectors and D holds the eigenvalues. Powers are then easy to compute, since only D is raised to the power.'],
    ],
    answers: [
      {
        question: 'How do I find the eigenvalues of a matrix?',
        answer: 'Solve the characteristic equation [1]:\n\n$$\\det(A - \\lambda I) = 0$$\n\nFor example, take $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$. The determinant of a 2 by 2 matrix is $ad - bc$ [2], so\n\n$$(2 - \\lambda)^2 - 1 = 0 \\quad\\Rightarrow\\quad \\lambda = 1 \\text{ or } \\lambda = 3$$\n\nThen solve $(A - \\lambda I)v = 0$ for each one to get its eigenvectors [1].',
        sources: [3, 0],
      },
      {
        question: 'What does the determinant tell me?',
        answer: 'Two things:\n\n- **Whether the matrix is invertible.** It is, exactly when the determinant is not zero [1].\n- **How it scales space.** The absolute value is the factor for area or volume, and a negative sign means the orientation flips [2].',
        sources: [0, 1],
      },
      {
        question: 'Why is diagonalization useful?',
        answer: 'It makes powers of a matrix easy to compute. If $A = PDP^{-1}$, then only the diagonal part is raised to the power [1]:\n\n$$A^k = P D^k P^{-1}$$\n\nThis works when $A$ has $n$ linearly independent eigenvectors [1].',
        sources: [4],
      },
    ],
  },
];
