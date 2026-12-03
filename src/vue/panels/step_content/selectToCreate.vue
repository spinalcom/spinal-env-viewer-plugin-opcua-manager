<template>
    <div class="step_content">

        <div class="discovered_state" v-if="state === STATES.discovered">
            <div class="selection_toolbar">
                <span>{{ checkedNodes.length }} node(s) selected · {{ creationRootCount }} creation root(s)</span>
                <div class="selection_actions">
                    <md-button class="md-dense md-primary" @click="selectAll">Select all</md-button>
                    <md-button class="md-dense" @click="clearSelection" :disabled="checkedNodes.length === 0">
                        Select none
                    </md-button>
                </div>
            </div>

            <div class="control_wrapper">
                <v-treeview dark selectable open-on-click hoverable transition
                    item-text="displayName" item-key="selectionKey" selected-color="primary"
                    v-model="checkedNodes" :items="treeFields">
                    <template v-slot:append="{ item }">
                        <md-button v-if="item.gatewayKey !== 'root'" class="md-icon-button md-dense root_button"
                            :class="{ 'md-primary': isCreationRoot(item) }" @click.stop="setCreationRoot(item)"
                            :title="isCreationRoot(item) ? 'Creation root' : 'Use as creation root'">
                            <md-icon>{{ isCreationRoot(item) ? "radio_button_checked" : "radio_button_unchecked" }}</md-icon>
                        </md-button>
                    </template>
                </v-treeview>
            </div>

            <div>
                <md-button class="md-raised md-primary" @click="nextStep"
                    :disabled="checkedNodes.length === 0">Next</md-button>
                <md-button class="md-raised md-accent" @click="goBack"> Cancel and Back</md-button>
            </div>
        </div>

    </div>
</template>

<script>

import { OPCUA_ORGAN_STATES, OPCUA_ORGAN_USER_CHOICE } from "spinal-model-opcua";
import { TreeViewComponent } from "@syncfusion/ej2-vue-navigations";


export default {
    name: "DiscoverStep",
    components: {
        "ejs-treeview": TreeViewComponent,
    },
    props: {
        stepName: { required: true },
        state: { required: true },
        treeFields: { required: true }
    },
    data() {
        this.STATES = OPCUA_ORGAN_STATES;
        this.CHOICES = OPCUA_ORGAN_USER_CHOICE;

        return {
            checkedNodes: [],
            creationRoots: {}
        }
    },

    methods: {

        collectLeafKeys(nodes, result = []) {
            for (const node of nodes || []) {
                if (node.children && node.children.length > 0) {
                    this.collectLeafKeys(node.children, result);
                } else if (node.selectionKey) {
                    result.push(node.selectionKey);
                }
            }

            return result;
        },

        selectAll() {
            this.checkedNodes = this.collectLeafKeys(this.treeFields);
        },

        clearSelection() {
            this.checkedNodes = [];
            this.creationRoots = {};
        },

        findNodeBySelectionKey(nodes, selectionKey) {
            for (const node of nodes || []) {
                if (node.selectionKey === selectionKey) return node;
                const child = this.findNodeBySelectionKey(node.children, selectionKey);
                if (child) return child;
            }

            return null;
        },

        isCreationRoot(item) {
            return this.creationRoots[item.gatewayKey] === item.selectionKey;
        },

        setCreationRoot(item) {
            const selectionsFromOtherGateways = this.checkedNodes.filter((key) => {
                const selectedNode = this.findNodeBySelectionKey(this.treeFields, key);
                return selectedNode && selectedNode.gatewayKey !== item.gatewayKey && selectedNode.gatewayKey !== "root";
            });

            this.$set(this.creationRoots, item.gatewayKey, item.selectionKey);
            this.checkedNodes = [...selectionsFromOtherGateways, item.selectionKey];
        },

        goToDiscovering() {
            this.$emit("discover");
        },

        nextStep() {
            this.$emit("nextStep", {
                stepName: this.stepName,
                checkedNodes: this.checkedNodes,
                creationRootKeys: Object.values(this.creationRoots)
            });
        },

        goBack() {
            this.$emit("goBack", this.stepName);
        },

        cancelDiscovering() {
            this.$emit("cancel");
        },

        retry() {
            this.$emit("retry");
        },

        askResult(useResult) {
            this.$emit("askResult", useResult);
        }
    },
    watch: {
        treeFields() {
            this.clearSelection();
        }
    },
    computed: {
        creationRootCount() {
            return Object.keys(this.creationRoots).length;
        },
        percent() {
            return this.progress.total === 0 ? 0 : ((this.progress.finished + this.progress.failed) / this.progress.total) * 100;
        }
    }
}
</script>

<style scoped>
.error_content {
    display: flex;
    align-items: center;
}

.progress_info {
    width: 100% !important;
    margin: 10px;
}

.selection_toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 42px;
    padding: 0 8px;
}

.selection_actions {
    display: flex;
    align-items: center;
}

.root_button {
    margin: 0 2px;
}
</style>
