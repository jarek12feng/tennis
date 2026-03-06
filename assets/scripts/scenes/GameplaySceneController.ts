import { _decorator, Component, Label, Node } from 'cc';
import { DataStore } from '../system/DataStore';

const { ccclass, property } = _decorator;

@ccclass('GameplaySceneController')
export class GameplaySceneController extends Component {
    @property(Label) modeLabel: Label | null = null;
    @property(Node) leftPowerHint: Node | null = null;
    @property(Node) rightDirHint: Node | null = null;

    start() {
        const profile = DataStore.loadProfile();
        if (this.modeLabel) this.modeLabel.string = `当前模式: ${profile.selectedMode}`;
        if (this.leftPowerHint) this.leftPowerHint.active = true;
        if (this.rightDirHint) this.rightDirHint.active = true;
    }
}
