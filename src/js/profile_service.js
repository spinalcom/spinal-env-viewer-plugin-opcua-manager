import { SPINAL_RELATION_PTR_LST_TYPE, SpinalGraphService, SpinalNode } from "spinal-env-viewer-graph-service";
import Utils from "./utilities";
import { SpinalBmsDevice } from "spinal-model-bmsnetwork";

// NAMES
export const CONTEXT_NAME = "OPCdeviceProfileContext";
export const ITEMS_GROUP_NAME = "Item_list";
export const SUPERVISION_NAME = "Supervision";

// TYPES
export const CONTEXT_TYPE = "OPCUA Profile";
export const PROFILE_TYPE = "OPCUADeviceProfile";
export const ITEM_LIST_TYPE = "itemList";
export const ITEM_TYPE = "item";
export const SUPERVISION_TYPE = "Supervision";
export const INTERVAL_TYPE = "Interval";

// RELATIONS
export const CONTEXT_TO_PROFILE_RELATION = "hasProfile";
export const PROFILE_TO_ITEMS_GROUP = "hasItems";
export const PROFILE_TO_SUPERVISION = "hasSupervision";
export const SUPERVISION_TO_INTERVAL = "hasIntervalTime";
export const ITEM_LIST_TO_ITEM = "hasItem";
export const INTERVAL_TO_ITEM = "hasItem";



class OPCUAProfileService {

    constructor() {
        this.context = null;
        this.itemListNodes = new WeakMap();
        this.supervisionNodes = new WeakMap();
    }

    async init() {
        this.context = await this.getContext(true);
        return this.context;
    }

    async getContext(createIfNotExist = false) {
        let context = SpinalGraphService.getContext(CONTEXT_NAME);
        if (!context && createIfNotExist)
            context = await SpinalGraphService.addContext(CONTEXT_NAME, CONTEXT_TYPE);
        
        return context;
    }

    // profile

    async linkProfileToDevice(devices, profile) {
        if (!this.context) await this.init();

        if(profile.getType().get() !== PROFILE_TYPE) throw new Error("profile must be " + PROFILE_TYPE + " Type")
        if (!Array.isArray(devices)) devices = [devices];

        const promises = devices.map(async device => {
            if (device.getType().get() === SpinalBmsDevice.nodeTypeName) {
                await this._removeOldProfile(device);
                return device.addChildInContext(profile, CONTEXT_TO_PROFILE_RELATION, SPINAL_RELATION_PTR_LST_TYPE, this.context); 
            }  

            return;
        })
        return Promise.all(promises);

    }

    async unlinkProfileToDevice(devices) {
        devices = Array.isArray(devices) ? devices : [devices];
        
        if (!this.context) await this.init();
        const promises = devices.map(device => this._removeOldProfile(device));
        return Promise.all(promises);
    }

    async getProfiles() {
        if (!this.context) await this.init();
        return this.context.getChildren(CONTEXT_TO_PROFILE_RELATION);
    }

    async createProfile(profileName, items = []) {
        const {profile, itemList} = await this._GenProfileNode(profileName);
        const itemsNodes = await this._createItemsNode(items);

        await this._runInBatches(
            itemsNodes,
            node => itemList.addChildInContext(node, ITEM_LIST_TO_ITEM, SPINAL_RELATION_PTR_LST_TYPE, this.context)
        );

        return this.context.addChildInContext(profile, CONTEXT_TO_PROFILE_RELATION, SPINAL_RELATION_PTR_LST_TYPE, this.context);
    }

    async generateProfile(deviceNode, context, name) {
        if (!name) name = deviceNode.getName().get();

        const endpoints = [];
        await Utils.browseEndpoints(deviceNode, context, (n) => endpoints.push(n.info.get()));
        return this.createProfile(name, endpoints);      
    }

    async getProfileLinked(deviceNode) {
        const children = await deviceNode.getChildren(CONTEXT_TO_PROFILE_RELATION);
        return children[0];
    }

    // end profile


    // Items

    async getItems(profile) {
        const itemListNode = await this.getItemListNode(profile);
        if (itemListNode) return itemListNode.getChildren(ITEM_LIST_TO_ITEM);

        return [];
    }

    async removeItemsFromList(profile, itemsToRemove) {
        if (!this.context) await this.init();
        if (!itemsToRemove || itemsToRemove.length === 0) return [];

        const itemListNode = await this.getItemListNode(profile);
        if (itemListNode) {
            const result = await this._runInBatches(
                itemsToRemove,
                node => itemListNode.removeChild(node, ITEM_LIST_TO_ITEM, SPINAL_RELATION_PTR_LST_TYPE)
            );
            profile.info.indirectModificationDate.set(Date.now());
            return result;
        }
    }

    async addItemToList(profileNode, itemsNodes) {
        if (!this.context) await this.init();
        if (!itemsNodes || itemsNodes.length === 0) return [];

        const itemListNode = await this.getItemListNode(profileNode);
        if (itemListNode) {
            const result = await this._runInBatches(
                itemsNodes,
                node => itemListNode.addChildInContext(node, ITEM_LIST_TO_ITEM, SPINAL_RELATION_PTR_LST_TYPE, this.context)
            );
            profileNode.info.indirectModificationDate.set(Date.now());
            return result;
        }
    }

    async getItemListNode(profile) {
        if (!this.context) await this.init();
        const cached = this.itemListNodes.get(profile);
        if (cached) return cached;

        const children = await profile.getChildrenInContext(this.context);
        const itemList = children.find(el => el.getName().get() === ITEMS_GROUP_NAME);
        if (itemList) this.itemListNodes.set(profile, itemList);
        return itemList;
    }

    // end Items


    // intervals
    async getIntervals(profile) {
        const supervisionNode = await this.getSupervisionNode(profile);

        if (supervisionNode) {
            const intervals = await supervisionNode.getChildren(SUPERVISION_TO_INTERVAL);
            const promises = intervals.map(async node => {
                return {
                    node,
                    children: await node.getChildren(INTERVAL_TO_ITEM)
                }
            })

            return Promise.all(promises);
        }

        return [];
    }

    async addIntervalToProfile(profile, intervalInfo, itemsNodes = []) {
        if (!this.context) await this.init();

        const supervisionNode = await this.getSupervisionNode(profile);
        
        const intervalNode = new SpinalNode(intervalInfo.name, INTERVAL_TYPE);
        intervalNode.info.add_attr({ value: intervalInfo.value });

        await supervisionNode.addChildInContext(intervalNode, SUPERVISION_TO_INTERVAL, SPINAL_RELATION_PTR_LST_TYPE, this.context);

        return this.addItemsToInterval(intervalNode, itemsNodes);
    }


    async addItemsToInterval(intervalNode, itemsNodes) {
        if (!this.context) await this.init();
        if (!Array.isArray(itemsNodes)) itemsNodes = [itemsNodes];
        itemsNodes = itemsNodes.filter(Boolean);
        if (itemsNodes.length === 0) return [];

        return this._runInBatches(
            itemsNodes,
            node => intervalNode.addChildInContext(node, INTERVAL_TO_ITEM, SPINAL_RELATION_PTR_LST_TYPE, this.context)
        );
    }

    async removeItemsFromInterval(intervalNode, itemsNodes) {
        if (!this.context) await this.init();
        if (!Array.isArray(itemsNodes)) itemsNodes = [itemsNodes];
        itemsNodes = itemsNodes.filter(Boolean);
        if (itemsNodes.length === 0) return [];

        return this._runInBatches(
            itemsNodes,
            node => intervalNode.removeChild(node, INTERVAL_TO_ITEM, SPINAL_RELATION_PTR_LST_TYPE)
        );
    }

    async removeIntervalFromProfile(profile, intervalNode) {
        if (!this.context) await this.init();
        const supervisionNode = await this.getSupervisionNode(profile);
        if (!supervisionNode) throw new Error("Profile has no supervision node");

        await supervisionNode.removeChild(intervalNode, SUPERVISION_TO_INTERVAL, SPINAL_RELATION_PTR_LST_TYPE);
        profile.info.indirectModificationDate.set(Date.now());
    }


    async getSupervisionNode(profile) {
        if (!this.context) await this.init();
        const cached = this.supervisionNodes.get(profile);
        if (cached) return cached;

        const children = await profile.getChildrenInContext(this.context);
        const supervision = children.find(el => el.getName().get() === SUPERVISION_NAME);
        if (supervision) this.supervisionNodes.set(profile, supervision);
        return supervision;
    }
    // end intervals

    


    // private functions

    async _GenProfileNode(profileName) {
        if (!this.context) await this.init();

        const profile = new SpinalNode(profileName.trim(), PROFILE_TYPE);
        const itemList = new SpinalNode(ITEMS_GROUP_NAME, ITEM_LIST_TYPE);
        const supervision = new SpinalNode(SUPERVISION_NAME, SUPERVISION_TYPE);

        return Promise.all([
            profile.addChildInContext(itemList, PROFILE_TO_ITEMS_GROUP, SPINAL_RELATION_PTR_LST_TYPE, this.context),
            profile.addChildInContext(supervision, PROFILE_TO_SUPERVISION, SPINAL_RELATION_PTR_LST_TYPE, this.context)
        ]).then(() => {
            this.itemListNodes.set(profile, itemList);
            this.supervisionNodes.set(profile, supervision);
            return {profile, supervision, itemList};  
        })
    }

    async _createItemsNode(items) {
        if (!Array.isArray(items)) items = [items];

        const nodes = [];
        for (let index = 0; index < items.length; index++) {
            const item = items[index];
            const node = new SpinalNode(item.name, ITEM_TYPE)
            node.info.add_attr({ 
                idNetwork : item.idNetwork, 
                path: item.path || ""
            });
            nodes.push(node);

            if ((index + 1) % 100 === 0) await this._yieldToUI();
        }

        return nodes;
    }

    async _runInBatches(items, operation, batchSize = 50) {
        const results = [];
        for (let index = 0; index < items.length; index += batchSize) {
            const batch = items.slice(index, index + batchSize);
            results.push(...await Promise.all(batch.map(operation)));
            if (index + batchSize < items.length) await this._yieldToUI();
        }
        return results;
    }

    _yieldToUI() {
        return new Promise(resolve => {
            if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => resolve());
            else setTimeout(resolve, 0);
        });
    }

    async _removeOldProfile(device) {
        const hasProfile = device.hasRelation(CONTEXT_TO_PROFILE_RELATION, SPINAL_RELATION_PTR_LST_TYPE);
        if(hasProfile)  return device.removeRelation(CONTEXT_TO_PROFILE_RELATION, SPINAL_RELATION_PTR_LST_TYPE);
    }


}


const opcuaProfileService = new OPCUAProfileService();

export default opcuaProfileService;
export { opcuaProfileService }
