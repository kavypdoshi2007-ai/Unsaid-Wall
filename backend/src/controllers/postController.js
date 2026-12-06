// src/controllers/postController.js
const prisma = require('../config/db');
const crypto = require('crypto');

// Helper function to generate an anonymous username including animals and birds
function generateUniqueDisplayName() {
  const adjectives = [
    'Quiet', 'Brave', 'Gentle', 'Resilient', 'Seeking', 'Calm', 'Hopeful', 'Wandering', 'Silent', 'Wise',
    'Patient', 'Kind', 'Noble', 'Bright', 'Peaceful', 'Strong', 'Warm', 'Serene', 'Loyal', 'Pure'
  ];

  // 50 Famous/Common Animals used in daily conversations
  const animals = [
    'Cat', 'Dog', 'Puppy', 'Kitten', 'Rabbit', 'Bunny', 'Lion', 'Tiger', 'Bear', 'Panda',
    'Elephant', 'Monkey', 'Deer', 'Fox', 'Wolf', 'Horse', 'Zebra', 'Giraffe', 'Camel', 'Cow',
    'Sheep', 'Goat', 'Pig', 'Mouse', 'Squirrel', 'Koala', 'Kangaroo', 'Cheetah', 'Leopard', 'Hippopotamus',
    'Gorilla', 'Chimpanzee', 'Donkey', 'Bull', 'Otter', 'Sloth', 'Hedgehog', 'Hamster', 'Seal', 'Dolphin',
    'Whale', 'Penguin', 'Jaguar', 'Panther', 'Buffalo', 'Alpaca', 'Llama', 'Rhino', 'Badger', 'Beaver'
  ];

  // 50 Famous/Common Birds used in daily conversations
  const birds = [
    'Owl', 'Parrot', 'Dove', 'Eagle', 'Falcon', 'Sparrow', 'Pigeon', 'Robin', 'Raven', 'Crow',
    'Swan', 'Duck', 'Goose', 'Peacock', 'Flamingo', 'Hummingbird', 'Hawk', 'Seagull', 'Canary', 'Macaw',
    'Cockatoo', 'Toucan', 'Woodpecker', 'Ostrich', 'Kingfisher', 'Nightingale', 'Swallow', 'Stork', 'Crane', 'Heron',
    'Pelican', 'Albatross', 'Puffin', 'Cardinal', 'Bluejay', 'Goldfinch', 'Swift', 'Magpie', 'Lark', 'Thrush',
    'Rooster', 'Hen', 'Chick', 'Turkey', 'Kite', 'Osprey', 'Penguin', 'Pheasant', 'Ibis', 'Vulture'
  ];
  
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  
  let identityWord;
  if (Math.random() < 0.5) {
    identityWord = birds[Math.floor(Math.random() * birds.length)];
  } else {
    identityWord = animals[Math.floor(Math.random() * animals.length)];
  }
  
  const uniqueId = crypto.randomInt(1, 101); 
  
  return `${adj}_${identityWord}${uniqueId}`;
}

const postController = {
  async getPreviewUsername(req, res, next) {
    try {
      const generatedName = generateUniqueDisplayName();
      return res.status(200).json({ display_name: generatedName });
    } catch (error) {
      next(error);
    }
  },

async getAllPosts(req, res, next) {
    try {
        const posts = await prisma.post.findMany({
          where: { is_reviewed: false },
          orderBy: { created_at: 'desc' },
            include: {
                user: {
                    select: {
                        id: true,
                        display_name_pool: true
                    }
                }
            }
        });
        return res.json(posts);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
},

async createPost(req, res, next) {
    try {
      const user_id = req.userData.id; 
      const { content, language, display_name } = req.body; 
      
      if (!content || typeof content !== 'string') {
        return res.status(400).json({ error: "Content field is required and must be a string." });
      }

      const finalDisplayName = display_name || generateUniqueDisplayName();

      // Define default safe base values matching Prisma schema enums
      let detectedEmotion = 'ANXIOUS';
      let detectedIntensity = 'low';
      let is_flagged = false;
      let flag_level = 'safe'; 
      let is_hidden = false;

      // 1. Immediate hardcoded emergency keyword check
      const highRiskTriggers = ["suicide", "kill myself", "end my life", "self harm", "want to die"];
      const hasEmergencyWord = content && highRiskTriggers.some(word => 
        content.toLowerCase().includes(word)
      );

      if (hasEmergencyWord) {
        is_flagged = true;
        flag_level = 'crisis';
        is_hidden = true;
        detectedIntensity = 'high';
        detectedEmotion = 'SAD';
      }

      // 2. Single AI Model Inference Execution
      const getEmotionClassifier = req.app.get('emotionClassifier');
      const emotionClassifier = getEmotionClassifier ? getEmotionClassifier() : null;

      if (emotionClassifier && !hasEmergencyWord) {
        try {
          // Run single quantized ONNX classification model
          const predictions = await emotionClassifier(content);

          if (predictions && predictions.length > 0) {
            const topPrediction = predictions.reduce((highest, current) => 
              (current.score > highest.score) ? current : highest, 
              predictions[0]
            );

            const rawLabel = topPrediction.label.toLowerCase(); // 'sadness', 'anger', 'fear', 'joy', 'love', 'surprise'
            const score = topPrediction.score || 0;

            // Map Hugging Face output to Prisma Emotion Enums
            switch (rawLabel) {
              case 'joy':
              case 'love':
              case 'hopeful':
                detectedEmotion = 'HOPEFUL';
                break;
              case 'sadness':
                detectedEmotion = 'SAD';
                break;
              case 'anger':
                detectedEmotion = 'ANGRY';
                break;
              case 'fear':
              case 'anxiety':
                detectedEmotion = 'ANXIOUS';
                break;
              case 'surprise':
                detectedEmotion = 'CONFUSED';
                break;
              default:
                detectedEmotion = 'ANXIOUS';
            }

            // Map confidence score to Intensity Levels
            if (score >= 0.85) {
              detectedIntensity = 'high';
            } else if (score >= 0.60) {
              detectedIntensity = 'med';
            } else {
              detectedIntensity = 'low';
            }

            // --- Single-Model Sentiment & Crisis Evaluation ---
            const isNegativeEmotion = ['sadness', 'fear', 'anger'].includes(rawLabel);
            const textLower = content.toLowerCase();

            // Escalation logic based on emotion + score
            if (isNegativeEmotion && score >= 0.95 && (detectedEmotion === 'SAD' || textLower.includes('overwhelmed'))) {
              const fatigueKeywords = ["tired", "exhausted", "sleepy", "drained"];
              const isJustFatigued = fatigueKeywords.some(word => textLower.includes(word));

              if (isJustFatigued) {
                is_flagged = true;
                flag_level = 'concerning'; 
                is_hidden = false;
                detectedIntensity = 'low'; 
              } else {
                is_flagged = true;
                flag_level = 'crisis';
                is_hidden = true;
                detectedIntensity = 'high'; 
              }
            } else if (isNegativeEmotion && score >= 0.80) {
              is_flagged = true;
              flag_level = 'concerning';
            }
          }
        } catch (classifierError) {
          console.error("🚨 Single Model Engine Error, using defaults:", classifierError);
        }

        // Contextual keyword overrides
        const textLower = content.toLowerCase();
        if (textLower.includes('hopeful') || textLower.includes('hope') || textLower.includes('happy') || textLower.includes('glad') || textLower.includes('excited')) {
          detectedEmotion = 'HOPEFUL';
          is_flagged = false;
          flag_level = 'safe';
          is_hidden = false;
        } else if (textLower.includes('lonely') || textLower.includes('alone') || textLower.includes('isolated')) {
          detectedEmotion = 'LONELY';
        } else if (textLower.includes('overwhelmed') || textLower.includes('too much') || textLower.includes('pressure')) {
          detectedEmotion = 'OVERWHELMED';
        } else if (textLower.includes('numb') || textLower.includes('empty') || textLower.includes('hollow')) {
          detectedEmotion = 'NUMB';
        }
      }

      // Format casing strictly for Database injection
      const normalizedIntensity = detectedIntensity.toLowerCase(); 
      const allowedLanguages = ['en', 'hi', 'gu'];
      const candidateLang = typeof language === 'string' ? language.toLowerCase() : 'en';
      const normalizedLanguage = allowedLanguages.includes(candidateLang) ? candidateLang : 'en';
      const normalizedFlagLevel = flag_level.toLowerCase();

      // 3. Atomic Multi-Write Database Operations
      const post = await prisma.post.create({
        data: { 
          user_id, 
          content: content.substring(0, 280),
          display_name: finalDisplayName, 
          emotion: detectedEmotion, 
          intensity: normalizedIntensity, 
          language: normalizedLanguage,
          is_flagged,
          flag_level: normalizedFlagLevel, 
          is_hidden,
          journal_entry: {
            create: {
              user_id,
              emotion: detectedEmotion,
              intensity: normalizedIntensity,
              note: content 
            }
          }
        },
        include: {
          journal_entry: true
        }
      });

      // Emit metrics updates via Socket.io
      const io = req.app.get('io');
      if (io) {
        io.emit('admin_metrics_update', {
          action: 'NEW_POST',
          post: { id: post.id, emotion: post.emotion, is_hidden: post.is_hidden }
        });
      }
      
      // 4. Automated Coach Emergency Handling
      if (post.flag_level === 'crisis') {
        const availableCoach = await prisma.coach.findFirst({
          where: { availability: 'available' },
          include: { user: { select: { display_name_pool: true } } }
        });

        let autoSession;

        if (availableCoach) {
          const [sessionResult] = await prisma.$transaction([
            prisma.session.create({
              data: {
                user_id: user_id,
                coach_id: availableCoach.id,
                status: 'active',
                started_at: new Date(),
                duration_minutes: 30,
                context_message: `🚨 [CRITICAL AUTO-ASSIGN] Assigned to you immediately due to system crisis alert.`
              }
            }),
            prisma.coach.update({
              where: { id: availableCoach.id },
              data: { availability: 'busy' }
            })
          ]);

          autoSession = sessionResult;

          if (io) {
            io.emit(`session_accepted_${user_id}`, { 
                sessionId: autoSession.id,
                coachName: availableCoach.user.display_name_pool?.[0] || 'A Support Specialist'
            });
            io.emit(`coach_emergency_assigned_${availableCoach.id}`, { sessionId: autoSession.id });
          }
        } else {
          autoSession = await prisma.session.create({
            data: {
              user_id: user_id,
              status: 'pending',
              duration_minutes: 30,
              context_message: `⚠️ [AUTOMATED EMERGENCY] No coaches were available for auto-assignment. Please claim immediately: "${content.substring(0, 50)}..."`
            }
          });

          const startSessionTimer = req.app.get('startSessionTimer');
          if (startSessionTimer) {
            startSessionTimer(autoSession.id, io);
          }

          if (io) {
            io.emit('new_session_request', {
              sessionId: autoSession.id,
              contextMessage: autoSession.context_message,
              createdAt: autoSession.created_at || new Date()
            });
          }
        }

        if (io) {
          io.emit('crisis_alert', { postId: post.id, content: post.content, timestamp: post.created_at });
        }

        return res.status(403).json({
          status: "INTERCEPTED",
          message: "Your post has been kept private. We hear you, and you are not alone. Let's connect you with a supportive space right now.\n iCall (9152987821), Vandrevala Foundation (1860-2662-345)",
          sessionId: autoSession.id 
        });
      }

      return res.status(201).json(post);
    } catch (error) {
      next(error);
    }
  },

  async getFeed(req, res, next) {
    try {
      const posts = await prisma.post.findMany({
        where: { is_hidden: false }, 
        orderBy: { created_at: 'desc' },
        include: {
          reactions: true,
          comments: {
            orderBy: { created_at: 'asc' },
            include: {
              user: {
                select: {
                  coach_profile: { select: { name: true } }
                }
              }
            }
          }
        }
      });
      return res.json(posts);
    } catch (error) {
      next(error);
    }
  },

  async getFlaggedPost(req, res, next) {
    try {
    const dashboardPosts = await prisma.post.findMany({
      where: {
        OR: [
          { is_flagged: true }
        ]
      },
      orderBy: { created_at: 'desc' }
    });
    
    res.json(dashboardPosts);
  } catch (error) {
    // This will print the actual database error to your terminal console if something breaks
    console.error("Mod Queue Error:", error); 
    res.status(500).json({ error: "Failed to fetch moderation queue", details: error.message });
  }
  },

  async addComment(req, res, next) {
    try {
      const user_id = req.userData.id; 
      const { postId } = req.params;
      const { content } = req.body;

      if (!content || typeof content !== 'string') {
        return res.status(400).json({ error: "Comment content is required and must be a string." });
      }

      const postExists = await prisma.post.findUnique({ where: { id: postId } });
      if (!postExists) {
        return res.status(404).json({ error: "Post not found." });
      }

      const comment = await prisma.comment.create({
        data: {
          post_id: postId,
          user_id: user_id,
          content: content.trim()
        },
        include: {
          user: {
            select: {
              coach_profile: { select: { name: true } } 
            }
          }
        }
      });

      return res.status(201).json(comment);
    } catch (error) {
      next(error);
    }
  },
  
  async updatePostVisibility(req, res, next) {
    try {
      const { postId } = req.params;
      const { is_hidden, is_reviewed } = req.body;

      if (!postId) {
        console.error("🚨 Post ID missing in request parameters.");
        return res.status(400).json({ error: "Post ID is required." });
      }

      const postExists = await prisma.post.findUnique({ where: { id: postId } });
      if (!postExists) {
        return res.status(404).json({ error: "Post not found." });
      }

      const updateData = {};
      if (typeof is_hidden === 'boolean') updateData.is_hidden = is_hidden;
      
      // If admin clicks Keep/Review, mark reviewed and clear flag so it leaves the queue
      if (is_reviewed === true) {
        updateData.is_reviewed = true;
        updateData.is_flagged = false;
      }

      const updatedPost = await prisma.post.update({
        where: { id: postId },
        data: updateData
      });

      return res.status(200).json({
        message: "Post status updated successfully.",
        post: updatedPost
      });
    } catch (error) {
      next(error);
    }
}
};

module.exports = postController;