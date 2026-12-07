<template>
  <div class="_panel_container">
    <md-steppers class="stepper_container" :md-active-step.sync="step" md-vertical md-linear>
      <!-- Step 1 -->
      <md-step :id="getId(STEPS.serverInfo)" md-label="Server Info" md-description="Enter OPC Server information"
        :md-editable="false" :md-done="step > STEPS.serverInfo">

        <server-info-step :serverInfo="serverInfo" :stepName="STEPS.serverInfo" @nextStep="nextStep"
          @addGateway="addGateway" @removeGateway="removeGateway" @upload="uploadGateways" @reset="resetServerInfo"
          :loading="isLoading" />
      </md-step>

      <!-- Step 2 -->
      <!-- <md-step
        :id="getId(STEPS.selectEntryPoint)"
        md-label="Entry point"
        md-description="Select the entry point"
        :md-editable="false"
        :md-done="step > STEPS.selectEntryPoint">

          <entry-point-step 
            :treeFields="entryPointTreeFields"
            :stepName="STEPS.selectEntryPoint" 
            @nextStep="nextStep" 
            @goBack="goBack" />

      </md-step> -->

      <!-- Step 2 -->
      <md-step :id="getId(STEPS.discovering)" md-label="Discovering" md-description="Launch the discovery"
        :md-editable="false" :md-done="step > STEPS.discovering">

        <discover-step :stepName="STEPS.discovering" :state="state" @discover="goToDiscovering" @nextStep="nextStep"
          @goBack="goBack" @cancel="cancelDiscovering" @retry="retry" :asking="ask" @askResult="ConfirmChoice"
          :progress="discoverProgress" />
      </md-step>

      <!-- Step 3 -->
      <md-step :id="getId(STEPS.discovered)" md-label="Discovered" md-description="select the nodes to create"
        :md-editable="false" :md-done="step > STEPS.discovered">

        <select-to-create :stepName="STEPS.discovered" :state="state" :treeFields="treeFields"
          @nextStep="goToCreationStep" @goBack="goBack" />

      </md-step>

      <!-- Step 4 -->
      <md-step :id="getId(STEPS.creation)" md-label="Create Nodes" md-description="Node creation" :md-editable="false">

        <create-node-step :stepName="STEPS.creation" :state="state" @create="createNodes" @goBack="goBack" />

      </md-step>
    </md-steppers>
  </div>
</template>

<script>
import { DISCOVER_OPCUA_PANEL } from "../../js/constants";
import { SpinalGraphService } from "spinal-env-viewer-graph-service";
import ServerInfoStep from "./step_content/server_info.vue";
import EntryPointStep from "./step_content/selectEntryPoint.vue";
import DiscoverStep from "./step_content/discoverDevice.vue";
import CreateNodeStep from "./step_content/createNodes.vue";
import SelectToCreate from "./step_content/selectToCreate.vue";
import { OPCUA_ORGAN_STATES, SpinalOPCUADiscoverModel } from "spinal-model-opcua";
import spinalExcelManager from "spinal-env-viewer-plugin-excel-manager-service";

const tJSON = require("./test.json");
const STEPS = Object.freeze({
  serverInfo: "1",
  // selectEntryPoint: "2",
  discovering: "2",
  discovered: "3",
  creation: "4",
});

export default {
  name: DISCOVER_OPCUA_PANEL,
  components: {
    "server-info-step": ServerInfoStep,
    "entry-point-step": EntryPointStep,
    "discover-step": DiscoverStep,
    "create-node-step": CreateNodeStep,
    "select-to-create": SelectToCreate
  },
  data() {
    this.STATES = OPCUA_ORGAN_STATES;
    this.spinalDiscover;
    this.spinalEntryPoint;
    this.context;
    this.graph;
    this.organ;
    this.devicesBindProcess;

    this.STEPS = STEPS;
    this.processBind = null;
    this.progressBindProcess = null;

    return {
      step: this.STEPS.serverInfo,
      state: this.STATES.initial,
      treeFields: [],
      entryPointTreeFields: [],
      checkedNodes: [],
      creationRootKeys: [],
      ask: false,
      isLoading: false,
      serverInfo: {
        name: "WBOX",
        gateways: [{ id: 0, address: "", port: "", endpoint: "", entryPoint: "", useLastResult: false, depth: -1 }]
      },
      discoverProgress: {
        total: 0,
        finished: 0,
        failed: 0
      }
    };
  },
  methods: {
    async opened({ graph, context, organ, serverInfo }) {
      this.graph = graph;
      this.context = context;
      this.organ = organ;

      if (serverInfo && serverInfo.name) this.serverInfo.name = serverInfo.name;

      this.initialized();
    },

    initialized() {
      this.spinalDiscover = undefined;
      this.state = OPCUA_ORGAN_STATES.initial;
      this.step = this.STEPS.serverInfo;
      this.spinalEntryPoint = undefined;
    },

    closed() {
      if (this.spinalDiscover) this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.cancelled);
    },

    getId(id) {
      return id.toString();
    },

    getOrganModel(nodeId) {
      const realNode = SpinalGraphService.getRealNode(nodeId);
      return realNode.getElement();
    },

    goToCreationStep({ checkedNodes, creationRootKeys = [], stepName }) {
      this.checkedNodes = checkedNodes;
      this.creationRootKeys = creationRootKeys;
      this.nextStep(stepName);
    },

    // step
    nextStep(step) {
      switch (step) {
        case this.STEPS.serverInfo:
        case this.STEPS.selectEntryPoint:
        case this.STEPS.discovering:
        case this.STEPS.discovered:
          this.step = (Number(step) + 1).toString();
          break;
      }
    },

    goBack(step) {
      switch (step) {
        case this.STEPS.discovering:
        case this.STEPS.discovered:
        case this.STEPS.selectEntryPoint:
        case this.STEPS.creation:
          this.step = (Number(step) - 1).toString();
          break;
      }

      if (this.spinalDiscover && step !== this.STEPS.creation) {
        this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.cancelled);
        this.state = OPCUA_ORGAN_STATES.initial;
      }

    },

    resetServerInfo() {
      this.serverInfo.gateways = [{ id: 0, address: "", port: "", endpoint: "", entryPoint: "", useLastResult: false, depth: -1 }];
    },

    //step end

    // server info

    addGateway() {
      const id = this.serverInfo.gateways[0].id + 1;
      this.serverInfo.gateways = [{ id, address: "", port: "", endpoint: "", entryPoint: "", useLastResult: false, depth: -1 }, ...this.serverInfo.gateways];
    },

    removeGateway(item) {
      const id = item.id;
      this.serverInfo.gateways = this.serverInfo.gateways.filter(el => el.id !== id);
    },

    uploadGateways() {
      let input = document.createElement("input");
      input.type = "file";
      input.accept = ".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel";
      input.click();

      input.addEventListener("change", async (event) => {
        this.isLoading = true;

        try {
          const file = event.target.files[0];
          const ips = await this.convertFileDataToJson(file);
          this.serverInfo.gateways = ips.map((el, index) => {
            return {
              id: index,
              address: el.address,
              port: el.port,
              endpoint: el.endpoint,
              entryPoint: el.entryPoint,
              useLastResult: el.useLastResult,
              depth: -1
            };
          });

          this.isLoading = false;
        } catch (error) {
          console.log(error);

          this.isLoading = false;
        }
      }, false);
    },

    async convertFileDataToJson(file) {
      const dataJson = await spinalExcelManager.convertExcelToJson(file);
      const ips = [];
      const fieldAliases = {
        address: ["address", "ip", "ip address", "host", "hostname", "server", "serveur", "server ip", "server address"],
        port: ["port", "server port"],
        endpoint: ["endpoint", "endpoint path", "endpoint url", "opcua endpoint", "opc ua endpoint", "url"],
        entryPoint: ["entry point", "entry point path", "entryPointPath", "entryPoint", "entryPath", "entry path", "path", "node path", "opcua path", "opc ua path", "chemin", "chemin opcua"],
        useLastResult: ["use last result", "use last result if exists", "last result", "reuse last result"]
      };

      const normalizeHeader = header => String(header).trim().toLowerCase().replace(/[^a-z0-9]/g, "");

      let index = 0;
      for (const key in dataJson) {
        if (Object.hasOwnProperty.call(dataJson, key)) {
          const values = dataJson[key];
          for (const item of values) {
            const normalizedValues = Object.create(null);
            for (const itemKey of Object.keys(item)) {
              const normalizedKey = normalizeHeader(itemKey);
              if (!Object.prototype.hasOwnProperty.call(normalizedValues, normalizedKey)) {
                normalizedValues[normalizedKey] = item[itemKey];
              }
            }

            const getField = field => {
              for (const alias of fieldAliases[field]) {
                const normalizedAlias = normalizeHeader(alias);
                const value = normalizedValues[normalizedAlias];
                if (value != null && value !== "") return value;
              }
              return undefined;
            };
            const address = getField("address");
            const port = getField("port");
            const endpoint = getField("endpoint");
            const entryPoint = getField("entryPoint");
            const useLastResult = getField("useLastResult");

            ips.push({
              id: index,
              address: address == null ? "" : address,
              port: port == null ? "" : port,
              endpoint: endpoint == null ? "" : endpoint,
              entryPoint: entryPoint == null ? "" : entryPoint,
              useLastResult: useLastResult == null ? false : useLastResult == "true" || useLastResult == "1",
              depth: -1
            });
            index++;
          }
        }
      }
      return ips;
    },

    // discover

    async createNewSpinalDiscover() {
      const serverInfo = {
        ...this.serverInfo,
        gateways: this.serverInfo.gateways.filter(el =>
          String(el.address || "").trim().length > 0 &&
          String(el.port || "").trim().length > 0
        )
      };

      this.spinalDiscover = new SpinalOPCUADiscoverModel(this.graph, this.context, this.organ, serverInfo);
      this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.readyToDiscover);

      await this.spinalDiscover.addToGraph();
      return this.spinalDiscover;
    },

    async goToDiscovering() {
      this.state = OPCUA_ORGAN_STATES.discovering;
      await this.createNewSpinalDiscover();
      this.bindDiscoverProgress();
      this.bindDiscoverState();
    },

    async goToDiscovered() {
      const tree = await this.spinalDiscover.getTreeDiscovered();
      this.checkedNodes = [];
      this.creationRootKeys = [];
      this.treeFields = (tree.children || []).map((gatewayTree, index) =>
        this.addSelectionKeys(gatewayTree, "root", String(index))
      );
      this.state = OPCUA_ORGAN_STATES.discovered;
    },

    async cancelDiscovering() {
      this.state = OPCUA_ORGAN_STATES.initial;
      this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.cancelled);
    },

    retry() {
      this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.discovering);
      this.state = OPCUA_ORGAN_STATES.discovering;
    },

    bindDiscoverProgress() {
      // bind is executed on init and on progress change
      this.progressBindProcess = this.spinalDiscover.progress.bind(async () => {
        const progress = this.spinalDiscover.progress.get();
        this.discoverProgress = progress;
      }, true);
    },

    bindDiscoverState() {
      this.processBind = this.spinalDiscover.state.bind(async () => {
        const state = this.spinalDiscover.state.get();
        switch (state) {
          case OPCUA_ORGAN_STATES.discovered:
            this.goToDiscovered();
            break;

          case OPCUA_ORGAN_STATES.error:
            this.state = OPCUA_ORGAN_STATES.error;
            break;
          case OPCUA_ORGAN_STATES.cancelled:
            await this.resetSpinalDiscover();
            break;
          case OPCUA_ORGAN_STATES.created:
            this.state = OPCUA_ORGAN_STATES.created;
            await this.resetSpinalDiscover();
            break;
          case OPCUA_ORGAN_STATES.pending:
            this.state = OPCUA_ORGAN_STATES.pending;
            this.ask = this.spinalDiscover.ask?.get() || false;
            break;
        }
      });
    },

    async resetSpinalDiscover() {
      if (this.spinalDiscover) {
        if (this.processBind) this.spinalDiscover.state.unbind(this.processBind);
        if (this.progressBindProcess) this.spinalDiscover.progress.unbind(this.progressBindProcess);
        await this.spinalDiscover.removeFromGraph();

        this.spinalDiscover = null;
        this.processBind = null;
        this.progressBindProcess = null;
      }

    },


    ConfirmChoice(choice) {
      this.spinalDiscover.changeChoice(choice);
      this.state = OPCUA_ORGAN_STATES.discovering;
    },


    // discover end

    // creation
    async createNodes() {
      this.state = OPCUA_ORGAN_STATES.creating;
      const treeSelected = await this.getTreeSelected();
      console.log("treeSelected", treeSelected);
      await this.spinalDiscover.setTreeToCreate(treeSelected);
      this.spinalDiscover.changeState(OPCUA_ORGAN_STATES.readyToCreate);

      // const processBind = this.spinalDiscover.state.bind(async () => {
      //   const state = this.spinalDiscover.state.get();

      //   if (state === OPCUA_ORGAN_STATES.created) {
      //     await this.spinalDiscover.removeFromGraph();
      //     this.state = OPCUA_ORGAN_STATES.created;
      //     this.spinalDiscover.state.unbind(processBind);
      //   }
      // });
    },

    async getTreeSelected() {
      const gatewayTrees = JSON.parse(JSON.stringify(this.treeFields));
      const obj = this.convertTreeSelectedToObj();
      let children;

      if (this.creationRootKeys.length > 0) {
        const creationRoots = new Set(this.creationRootKeys);
        const rootsByGateway = await Promise.all(
          gatewayTrees.map((gatewayTree) =>
            this.getSelectedRootTrees(gatewayTree, obj, creationRoots)
          )
        );
        children = rootsByGateway.flat();
      } else {
        children = (await Promise.all(
          gatewayTrees.map((gatewayTree) => this.filterTree(gatewayTree, obj))
        )).filter(Boolean);
      }

      return this.removeSelectionKeys({
        nodeId: "root",
        displayName: "Root",
        children
      });
    },

    convertTreeSelectedToObj() {
      return this.checkedNodes.reduce((o, id) => {
        o[id] = true;
        return o;
      }, Object.create(null))
    },

    async filterTree(tree, nodeSelected) {
      if (!tree) return null;
      if (nodeSelected[tree.selectionKey]) return tree;

      const promises = (tree.children || []).map((child) => this.filterTree(child, nodeSelected));

      const childrenFiltered = await Promise.all(promises).then((result) => result.filter(Boolean));

      if (childrenFiltered.length > 0) {
        const copy = Object.assign({}, tree);
        copy.children = childrenFiltered;
        return copy;
      } else {
        return null;
      }
    },

    async getSelectedRootTrees(tree, nodeSelected, creationRoots, inheritedServer = null) {
      if (!tree) return [];

      const server = tree.server || inheritedServer;
      if (creationRoots.has(tree.selectionKey)) {
        const selectedTree = await this.filterTree(tree, nodeSelected);
        if (!selectedTree) return [];

        return [Object.assign({}, selectedTree, server ? { server } : {})];
      }

      const children = await Promise.all(
        (tree.children || []).map((child) =>
          this.getSelectedRootTrees(child, nodeSelected, creationRoots, server)
        )
      );
      return children.flat();
    },

    addSelectionKeys(tree, inheritedGateway = "root", lineage = "0") {
      if (!tree) return tree;

      const server = tree.server;
      const gateway = server
        ? `${[server.address || server.ip || "", server.port || "", server.endpoint || ""].join(":")}|${lineage}`
        : inheritedGateway;
      const nodeIdentity = tree.path || this.serializeNodeId(tree.nodeId) || lineage;
      const copy = Object.assign({}, tree, {
        gatewayKey: gateway,
        selectionKey: `${gateway}|${nodeIdentity}|${lineage}`
      });

      copy.children = (tree.children || []).map((child, index) =>
        this.addSelectionKeys(child, gateway, `${lineage}.${index}`)
      );

      return copy;
    },

    serializeNodeId(nodeId) {
      if (nodeId == null) return "";
      if (typeof nodeId === "string" || typeof nodeId === "number") return String(nodeId);

      try {
        return JSON.stringify(nodeId);
      } catch (error) {
        return String(nodeId);
      }
    },

    removeSelectionKeys(tree) {
      if (!tree) return tree;

      const copy = Object.assign({}, tree);
      delete copy.selectionKey;
      delete copy.gatewayKey;
      copy.children = (tree.children || []).map((child) => this.removeSelectionKeys(child));
      return copy;
    },

    // creation end

    formatTree(tree, parentId) {
      return tree.reduce((list, item) => {
        const hasChild =
          item.children && item.children.length > 0 ? true : false;
        const copy = {
          displayName: item.displayName,
          nodeId: item.nodeId,
          parentId,
        };
        if (hasChild)
          list.push(...this.formatTree(item.children, item.nodeId).flat());

        list.push(copy);
        return list;
      }, []);
    },

    convertToObj(tree, parentId, obj) {
      return tree.reduce((list, item) => {
        const hasChild =
          item.children && item.children.length > 0 ? true : false;
        const copy = {
          name: item.displayName,
          displayName: item.displayName,
          nodeId: item.nodeId,
          parentId,
        };
        if (hasChild)
          list.push(
            ...this.convertToObj(item.children, item.nodeId, obj).flat()
          );

        obj[copy.nodeId] = copy;
        list.push(copy);
        return list;
      }, []);
    },
  },

  async beforeDestroy() {
    await this.spinalDiscover.remove(this.graph);
  },
};
</script>

<style>
/* @import url("https://fonts.googleapis.com/css?family=Roboto:100,300,400,500,700,900|Material+Icons"); */
</style>

<style lang="scss">
._panel_container {
  width: 100%;
  height: 100%;

  .stepper_container {
    width: 100%;
    height: calc(100% - 60px);
    background: transparent !important;

    .form {
      width: 90%;

      .md-field {
        min-height: unset !important;
      }
    }

    .initial_state {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .discovering_state {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .discovered_state {
      .control_wrapper {
        height: 350px;
        overflow-y: auto;
      }
    }
  }
}
</style>

<style lang="scss">
._panel_container * {
  box-sizing: border-box !important;
}

._panel_container {
  .stepper_container {
    .md-steppers-wrapper {
      width: 100%;
      height: 100%;

      .md-steppers-container {
        width: 100%;
        height: 100%;

        .md-stepper-content.md-active {
          width: calc(100% - 60px);
          min-height: 390px;
        }
      }
    }
  }
}
</style>


<style>
._panel_container .md-stepper-content {
  padding-right: 0px !important;
  padding-bottom: 0px !important;
}
</style>
