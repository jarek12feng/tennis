import { _decorator, Button, Component, Label, director } from 'cc';
import { DataStore, ModeType } from '../system/DataStore';

const { ccclass, property } = _decorator;

@ccclass('ModeSelectSceneController')
export class ModeSelectSceneController extends Component {
    @property([Button]) modeButtons: Button[] = [];
    @property([Label]) modeLabels: Label[] = [];

    private readonly modes: ModeType[] = ['classic8', 'timeRush', 'trickShot'];

    start() {
        this.modeButtons.forEach((btn, i) => {
            const mode = this.modes[i] || 'classic8';
            if (this.modeLabels[i]) this.modeLabels[i].string = this.getModeText(mode);
            btn.node.on(Button.EventType.CLICK, () => {
                const profile = DataStore.loadProfile();
                profile.selectedMode = mode;
                DataStore.saveProfile(profile);
                director.loadScene('Scene_Gameplay');
            });
        });
    }

    private getModeText(mode: ModeType): string {
        switch (mode) {
            case 'classic8': return '经典8球';
            case 'timeRush': return '限时冲刺';
            case 'trickShot': return '技巧挑战';
            default: return '经典8球';
        }
    }
}
