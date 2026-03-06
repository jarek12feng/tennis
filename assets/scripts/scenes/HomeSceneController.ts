import { _decorator, Button, Component, Label, Node, director } from 'cc';
import { DataStore } from '../system/DataStore';

const { ccclass, property } = _decorator;

@ccclass('HomeSceneController')
export class HomeSceneController extends Component {
    @property(Node) profilePanel: Node | null = null;
    @property(Button) startButton: Button | null = null;

    start() {
        const profile = DataStore.loadProfile();
        if (this.profilePanel) {
            const label = this.profilePanel.getComponentInChildren(Label);
            if (label) label.string = `金币: ${profile.coin}  球杆: ${profile.cueName}`;
        }
        this.startButton?.node.on(Button.EventType.CLICK, () => director.loadScene('Scene_ModeSelect'));
    }
}
