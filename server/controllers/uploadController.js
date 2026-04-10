import multer from 'multer';
import { createRequire } from 'module';
import User from '../models/User.js';
import { generateWithFallback } from '../utils/gemini.js';

const require = createRequire(import.meta.url);
const pdf = require('pdf-parse/lib/pdf-parse.js');

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed'), false);
    }
    cb(null, true);
  },
});

// Same helper as authController — keeps response shape identical
const formatUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  skills: user.skills || [],
  projects: user.projects || [],
  experience_level: user.experience_level || '',
  hasResume: !!(user.resumeText && user.resumeText.length > 0),
  resumeUploadedAt: user.updatedAt,
});

export const uploadResume = [
  upload.single('resume'),

  async (req, res) => {
    try {
      if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

      // Parse PDF
      let pdfData;
      try {
        pdfData = await pdf(req.file.buffer);
      } catch (err) {
        console.error('PDF PARSE ERROR:', err.message);
        return res.status(400).json({ error: 'Failed to read PDF. Make sure it is a valid, text-based PDF.' });
      }

      const resumeText = pdfData.text?.trim();
      if (!resumeText || resumeText.length < 50) {
        return res.status(400).json({ error: 'Resume appears to be empty or is a scanned image. Please upload a text-based PDF.' });
      }

      console.log('Resume text extracted, length:', resumeText.length);

      // Extract structured data with Gemini
      let resumeData = { skills: [], projects: [], experience_level: '' };

      try {
        const { text } = await generateWithFallback(`
Extract structured data from this resume. Return ONLY valid JSON, no markdown fences, no preamble.

{
  "skills": ["skill1", "skill2"],
  "projects": [
    { "name": "Project Name", "tech": ["tech1", "tech2"], "description": "one sentence description" }
  ],
  "experience_level": "Junior | Mid | Senior"
}

Resume text:
${resumeText.substring(0, 8000)}`);

        const raw = text.trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/i, '')
          .trim();

        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.skills) && parsed.skills.length > 0)
            resumeData.skills = parsed.skills;
          if (Array.isArray(parsed.projects))
            resumeData.projects = parsed.projects;
          if (parsed.experience_level)
            resumeData.experience_level = parsed.experience_level;
        }

        console.log('Resume parsed:', {
          skills: resumeData.skills.length,
          projects: resumeData.projects.length,
          level: resumeData.experience_level,
        });
      } catch (err) {
        console.error('Gemini extraction error:', err.message);
      }

      // Fallback keyword extraction if AI returned nothing
      if (resumeData.skills.length === 0) {
        console.warn('AI extraction failed — using keyword fallback');
        const knownSkills = [
          'JavaScript', 'TypeScript', 'React', 'Vue', 'Angular', 'Node.js', 'Express',
          'Python', 'Java', 'C++', 'Go', 'Rust', 'PHP', 'Ruby',
          'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'SQL',
          'HTML', 'CSS', 'Tailwind', 'Bootstrap',
          'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure',
          'Git', 'GraphQL', 'REST', 'Next.js', 'Django', 'Spring Boot',
        ];
        resumeData.skills = knownSkills.filter(s =>
          resumeText.toLowerCase().includes(s.toLowerCase())
        );
      }

      // Save to DB — this replaces any previous resume data
      const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        {
          resumeText,
          skills: resumeData.skills,
          projects: resumeData.projects,
          experience_level: resumeData.experience_level,
        },
        { new: true }
      );

      if (!updatedUser) return res.status(404).json({ error: 'User not found' });

      console.log('Resume saved for user:', req.user._id);

      // Return the same shape as login/register/getMe
      // This lets AuthContext.updateUser() work correctly in all cases
      res.json(formatUser(updatedUser));

    } catch (err) {
      console.error('UPLOAD CONTROLLER ERROR:', err.message);
      res.status(500).json({ error: 'Internal server error during upload.' });
    }
  },
];