const { getRandomPersonalities } = require('./ai-personalities');
const aiService = require('./ai-service');

class DebateManager {
  constructor() {
    this.activeSessions = new Map(); // sessionId -> session state
    this.nextSessionId = 1; // Simple counter for session IDs
  }

  async createSession(problem, difficulty, memberCount) {
    try {
      const sessionId = this.nextSessionId++;
      
      // Get random personalities for the session
      const personalities = getRandomPersonalities(memberCount);
      
      // Create participants with simple IDs
      const participants = personalities.map((personality, index) => ({
        id: index + 1,
        ...personality
      }));

      // Initialize session state
      const sessionState = {
        id: sessionId,
        problem,
        difficulty,
        participants,
        currentSpeakerIndex: 0,
        isPaused: false,
        isComplete: false,
        roundCount: 0,
        maxRounds: memberCount * 2, // 2 rounds per participant
        debateHistory: [],
        created_at: new Date().toISOString()
      };

      this.activeSessions.set(sessionId, sessionState);

      return {
        sessionId,
        participants,
        sessionState
      };
    } catch (error) {
      console.error('Error creating session:', error);
      throw error;
    }
  }

  async getSession(sessionId) {
    // Check if session is in memory
    if (this.activeSessions.has(sessionId)) {
      return this.activeSessions.get(sessionId);
    }

    // If not in memory, session doesn't exist (no persistence)
    throw new Error('Session not found');
  }

  async generateNextResponse(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (!session || session.isComplete || session.isPaused) {
      return null;
    }

    const currentParticipant = session.participants[session.currentSpeakerIndex];
    if (!currentParticipant) {
      return null;
    }

    try {
      // Generate AI response
      const response = await aiService.generateResponse(
        currentParticipant,
        session.problem,
        session.debateHistory,
        session.difficulty
      );

      const message = {
        id: session.debateHistory.length + 1,
        session_id: sessionId,
        participant_id: currentParticipant.id,
        content: response,
        name: currentParticipant.name,
        personality: currentParticipant.personality,
        specialty: currentParticipant.specialty,
        created_at: new Date().toISOString()
      };

      // Update session state
      session.debateHistory.push(message);
      session.roundCount++;
      session.currentSpeakerIndex = (session.currentSpeakerIndex + 1) % session.participants.length;

      // Check if debate should end
      if (session.roundCount >= session.maxRounds) {
        session.isComplete = true;
      }

      return message;
    } catch (error) {
      console.error('Error generating response:', error);
      throw error;
    }
  }

  async pauseSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.isPaused = true;
    }
  }

  async resumeSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.isPaused = false;
    }
  }

  async kickParticipant(sessionId, participantId) {
    try {
      // Update session state
      const session = this.activeSessions.get(sessionId);
      if (session) {
        session.participants = session.participants.filter(p => p.id !== participantId);
        
        // Adjust current speaker index if needed
        if (session.currentSpeakerIndex >= session.participants.length) {
          session.currentSpeakerIndex = 0;
        }

        // Recalculate max rounds
        session.maxRounds = session.participants.length * 2;
      }

      return true;
    } catch (error) {
      console.error('Error kicking participant:', error);
      throw error;
    }
  }

  async addParticipant(sessionId, personality) {
    try {
      const session = this.activeSessions.get(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      const newParticipant = {
        id: session.participants.length + 1,
        ...personality
      };

      // Update session state
      session.participants.push(newParticipant);
      session.maxRounds = session.participants.length * 2;

      return newParticipant;
    } catch (error) {
      console.error('Error adding participant:', error);
      throw error;
    }
  }

  async forceVote(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.isComplete = true;
    }
  }

  getSessionStatus(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      return null;
    }

    return {
      id: session.id,
      problem: session.problem,
      difficulty: session.difficulty,
      participants: session.participants,
      isPaused: session.isPaused,
      isComplete: session.isComplete,
      roundCount: session.roundCount,
      maxRounds: session.maxRounds,
      currentSpeaker: session.participants[session.currentSpeakerIndex] || null,
      created_at: session.created_at
    };
  }



  async deleteSession(sessionId) {
    try {
      // Remove from active sessions
      this.activeSessions.delete(sessionId);
      return true;
    } catch (error) {
      console.error('Error deleting session:', error);
      throw error;
    }
  }
}

module.exports = new DebateManager();
