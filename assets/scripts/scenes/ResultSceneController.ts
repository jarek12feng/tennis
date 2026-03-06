import { _decorator, Button, Component, Label, director } from 'cc';
import { DataStore } from '../system/DataStore';

const { ccclass, property } = _decorator;

@ccclass('ResultSceneController')
export class ResultSceneController extends Component {
    @property(Label) titleLabel: Label | null = null;
    @property(Label) detailLabel: Label | null = null;
    @property(Button) againButton: Button | null = null;
    @property(Button) homeButton: Button | null = null;

    start() {
        const result = DataStore.loadResult();
        if (this.titleLabel) this.titleLabel.string = result.win ? '胜利' : '再接再厉';
        if (this.detailLabel) {
            this.detailLabel.string = `模式: ${result.mode}  奖励金币: +${result.rewardCoin}  用时: ${result.elapsedSec}s`;
        }
        this.againButton?.node.on(Button.EventType.CLICK, () => director.loadScene('Scene_Gameplay'));
        this.homeButton?.node.on(Button.EventType.CLICK, () => director.loadScene('Scene_Home'));
    }
}
