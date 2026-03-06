import { loadProfile, loadResult, saveProfile, saveResult } from './GameData';

export type ModeType = 'classic8' | 'timeRush' | 'trickShot';

export type PlayerProfile = ReturnType<typeof loadProfile>;
export type MatchResult = ReturnType<typeof loadResult>;

export class DataStore {
    static loadProfile(): PlayerProfile {
        return loadProfile();
    }

    static saveProfile(profile: PlayerProfile) {
        saveProfile(profile);
    }

    static saveResult(result: MatchResult) {
        saveResult(result);
    }

    static loadResult(): MatchResult {
        return loadResult();
    }
}
