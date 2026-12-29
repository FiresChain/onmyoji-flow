<template>
  <div
    class="toolbar onmyoji-flow-toolbar"
    :class="{ 'toolbar--embed': props.isEmbed }"
  >
    <div class="export-action">
      <el-button
        type="primary"
        class="export-command"
        :loading="!!snapshot?.busy.value && !state.previewVisible"
        @click="prepareCapture"
        ><Download v-if="!snapshot?.busy.value" />{{
          t("prepareCapture")
        }}</el-button
      >
    </div>
    <div class="toolbar-actions">
      <el-button
        class="flow-action"
        v-if="props.isEmbed"
        @click="startTeamImport"
        >{{ t("importDialog.createCard") }}</el-button
      >
      <el-dropdown popper-class="onmyoji-flow-popper" trigger="click">
        <el-button text class="menu-trigger"
          >{{ t("toolbar.menu.file") }}<ArrowDown class="menu-caret"
        /></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-if="props.isEmbed" @click="openImportDialog">{{
              t("import")
            }}</el-dropdown-item>
            <el-dropdown-item v-else @click="openWorkspaceFile">{{
              t("toolbar.menu.file.importWorkspace")
            }}</el-dropdown-item>
            <el-dropdown-item @click="handleExport">{{
              t("export")
            }}</el-dropdown-item>
            <el-dropdown-item
              v-if="!props.isEmbed && filesStore.hasSavedWorkspaceBackup"
              @click="filesStore.exportSavedWorkspace"
              >{{ t("exportSavedWorkspace") }}</el-dropdown-item
            >
            <el-dropdown-item @click="handlePreviewData">{{
              t("previewData")
            }}</el-dropdown-item>
            <el-dropdown-item @click="prepareCapture">{{
              t("prepareCapture")
            }}</el-dropdown-item>
            <el-dropdown-item
              v-if="templateAuthoringEnabled || teamTemplates.isDesignTab()"
              divided
              @click="teamTemplates.openCapture"
              >{{ t("toolbar.menu.file.saveTemplate") }}</el-dropdown-item
            >
            <el-dropdown-item
              :divided="
                !templateAuthoringEnabled && !teamTemplates.isDesignTab()
              "
              @click="teamTemplates.openManager"
              >{{ t("toolbar.menu.file.templates") }}</el-dropdown-item
            >
            <el-dropdown-item v-if="!props.isEmbed" @click="loadExample">{{
              t("loadExample")
            }}</el-dropdown-item>
            <el-dropdown-item
              divided
              class="danger-command"
              @click="handleClearCanvas"
              >{{ t("clearCanvas") }}</el-dropdown-item
            >
            <el-dropdown-item
              class="danger-command"
              @click="handleResetWorkspace"
              >{{ t("resetWorkspace") }}</el-dropdown-item
            >
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button text class="menu-trigger" @click="openContentSettings()">{{
        t("toolbar.menu.settings")
      }}</el-button>
      <el-dropdown
        popper-class="onmyoji-flow-popper"
        v-if="!props.isEmbed"
        trigger="click"
      >
        <el-button text class="menu-trigger"
          >{{ t("toolbar.menu.help") }}<ArrowDown class="menu-caret"
        /></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item @click="showUpdateLog">{{
              t("updateLog")
            }}</el-dropdown-item>
            <el-dropdown-item @click="showFeedbackForm">{{
              t("feedback")
            }}</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
    <div v-if="!props.isEmbed" class="canvas-shortcuts">
      <button
        type="button"
        v-for="control in canvasTools"
        :key="control.key"
        :aria-pressed="control.value.value"
        :title="t('settings.' + control.key + 'Help')"
        :aria-label="t('flowEditor.controls.' + control.key)"
        @click="control.value.value = !control.value.value"
      >
        <component :is="control.icon" /><span>{{
          t("flowEditor.controls." + control.key)
        }}</span>
      </button>
    </div>

    <EditorSettings
      v-if="state.showPreferences"
      :language="currentLanguage"
      :languages="languageOptions"
      :watermark="watermark"
      :content="content"
      :content-target="contentTarget"
      @content-applied="emit('content-applied', $event)"
      :controls="canvasTools"
      :ai-target="aiSettingsTarget"
      @close="state.showPreferences = false"
      @save="savePreferences"
      @apply="applyThemeToCurrentCanvas"
    >
      <template #themeActions>
        <el-button
          v-if="project?.layout !== 'dojo'"
          class="theme-management"
          @click="manageThemes"
          >{{ t("settings.myThemes") }}<TopRight
        /></el-button>
      </template>
      <template #theme>
        <p
          v-if="project?.layout !== 'portrait' && project?.layout !== 'dojo'"
          class="theme-hint"
        >
          {{ t("settings.themeScope") }}
        </p>
        <ThemeGallery
          :pvp="project?.layout === 'dojo'"
          :selected="themeDraft ?? activeTheme"
          :templates="
            project?.layout === 'portrait'
              ? teamTemplates.userTemplates.value
              : undefined
          "
          @select="themeDraft = $event"
        />
      </template>
      <template #managers>
        <button type="button" @click="openAssetManager">
          <Collection />{{ t("assetManager") }}<TopRight />
        </button>
        <button type="button" @click="openRuleManager">
          <Finished />{{ t("ruleManager") }}<TopRight />
        </button>
      </template>
    </EditorSettings>

    <!-- 更新日志对话框 -->
    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-if="!props.isEmbed"
      v-model="state.showUpdateLogDialog"
      :title="t('updateLog')"
      width="620px"
    >
      <ul>
        <li v-for="(log, index) in updateLogs" :key="index">
          <strong
            >{{ t("updateLog.versionPrefix") }} {{ log.version }} -
            {{ log.date }}</strong
          >
          <ul>
            <li v-for="(change, idx) in log.changes" :key="idx">
              {{ change }}
            </li>
          </ul>
        </li>
      </ul>
    </el-dialog>

    <!-- 问题反馈对话框 -->
    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-if="!props.isEmbed"
      v-model="state.showFeedbackFormDialog"
      :title="t('feedback')"
      width="338px"
    >
      <div class="flow-contact">
        <img
          crossorigin="anonymous"
          :src="contactImageUrl"
          :alt="t('feedback')"
        /><span>{{ t("feedback.contactTitle") }}</span>
      </div>
    </el-dialog>

    <!-- 预览弹窗 -->
    <el-dialog
      class="onmyoji-flow-dialog snapshot-dialog"
      id="preview-container"
      v-model="state.previewVisible"
      :width="snapshotBlocked ? 'min(94vw, 720px)' : '94vw'"
      :align-center="snapshotBlocked"
      top="3vh"
      title="导出图片"
      :before-close="handleClose"
      @closed="!state.previewVisible && snapshot.clear()"
    >
      <SnapshotPanel
        v-if="snapshot && state.previewVisible"
        :session="snapshot"
        :src="state.previewImage ?? ''"
        :alt="t('preview.alt')"
        :cover-label="t('importDialog.downloadCover')"
        :download-label="t('common.download')"
        @download="downloadImage"
        @archive="downloadPages"
        @locate="locateExportIssue"
      />
    </el-dialog>

    <!-- 数据预览对话框 -->
    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-model="state.showDataPreviewDialog"
      :title="t('previewData')"
      width="840px"
    >
      <div style="max-height: 600px; overflow-y: auto">
        <pre
          class="onmyoji-flow-data-preview"
          style="
            background: #f5f5f5;
            padding: 16px;
            border-radius: 4px;
            font-size: 12px;
            line-height: 1.5;
          "
          >{{ state.previewDataContent }}</pre
        >
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="state.showDataPreviewDialog = false">{{
            t("common.close")
          }}</el-button>
          <el-button type="primary" @click="copyDataToClipboard">{{
            t("copyClipboard")
          }}</el-button>
        </span>
      </template>
    </el-dialog>

    <el-dialog
      v-if="props.isEmbed"
      class="onmyoji-flow-dialog team-import-dialog"
      :class="{
        'team-import-dialog--preview': hasTeamCodePreview,
        'team-import-dialog--linked': linkedBatch && batchRows.length,
        'team-import-dialog--cover': coverMode,
        'team-import-dialog--batch': batchRows.length,
      }"
      v-model="state.showImportDialog"
      title="导入数据"
      @paste="handleOutputPaste($event)"
      :width="
        hasTeamCodePreview || (linkedBatch && batchRows.length)
          ? 'min(980px, 94vw)'
          : batchRows.length
            ? 'min(680px, 94vw)'
            : 'min(560px, 94vw)'
      "
      :top="batchRows.length ? '4vh' : '8vh'"
      :close-on-click-modal="!batchRows.length && !state.importingTeamCode"
      :close-on-press-escape="!state.importingTeamCode"
      :show-close="!state.importingTeamCode"
    >
      <template #header="{ titleId, titleClass }">
        <span :id="titleId" :class="titleClass">{{
          directTeam ? t("importDialog.createCard") : t("importDialog.title")
        }}</span>
      </template>
      <el-form
        label-width="88px"
        class="import-form"
        :class="{ 'batch-form': batchRows.length }"
      >
        <el-form-item
          v-show="!directTeam && !batchRows.length"
          :label="t('importDialog.source')"
        >
          <el-radio-group
            v-model="importSource"
            :disabled="
              !!batchRows.length ||
              state.importingTeamCode ||
              state.decodingTeamCodeQr
            "
          >
            <el-radio-button label="json">{{
              t("importDialog.source.json")
            }}</el-radio-button>
            <el-radio-button label="teamCode">{{
              t("importDialog.source.teamCode")
            }}</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <TeamOutputTabs
          v-if="importSource === 'teamCode'"
          :model-value="layout"
          :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
          @update:model-value="chooseLayout"
        />
        <template v-if="linkedBatch">
          <DojoInputs
            :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
            :config-count="configCount"
            :battle-count="battleCount"
            @files="(role, files) => selectTeamBatchFiles(files, role)"
            @code="(role, code) => addBatchCode(code, role)"
          />
          <p v-if="autoDojo && linkedPair" class="batch-advice" role="status">
            已匹配到配置码和翻牌码，自动切换到 PVP 排版。想逐队出图可选竖版。
          </p>
          <div v-if="roleMismatch" class="batch-advice" role="status">
            有些图片的配装状态与所选用途不同。
            <el-button
              text
              type="primary"
              size="small"
              :disabled="state.importingTeamCode"
              @click="autoGroup"
              >按配装状态重新分组</el-button
            >
          </div>
        </template>
        <div v-else-if="batchRows.length" class="batch-mode">
          <span>{{
            coverMode
              ? "每张图片生成一张 16∶9 视频封面"
              : "按顺序生成独立阵容卡，拼成一张长图"
          }}</span>
          <el-button
            class="flow-action"
            size="small"
            :disabled="state.importingTeamCode"
            @click="triggerTeamCodeQrImport"
            >追加图片</el-button
          >
        </div>
        <el-form-item
          v-if="importSource === 'teamCode'"
          v-show="!batchRows.length && !linkedBatch"
          :label="t('importDialog.qr')"
        >
          <div class="team-code-qr-actions">
            <input
              ref="teamCodeQrInputRef"
              type="file"
              accept="image/*"
              multiple
              :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
              class="asset-upload-input"
              @change="handleTeamCodeQrImport"
            />
            <el-button
              class="flow-action"
              :loading="state.decodingTeamCodeQr && !readingClipboard"
              :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
              @click="triggerTeamCodeQrImport"
            >
              {{ t("importDialog.qrChoose") }}
            </el-button>
            <el-button
              :loading="readingClipboard"
              :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
              @click="pasteTeamCodeFromClipboard"
            >
              {{ t("importDialog.pasteClipboard") }}
            </el-button>
            <span class="team-code-qr-tip">{{
              coverMode ? t("importDialog.videoCover") : t("importDialog.qrTip")
            }}</span>
          </div>
        </el-form-item>
        <el-form-item
          v-if="importSource === 'teamCode'"
          v-show="!batchRows.length && !linkedBatch"
          :label="t('importDialog.teamCode')"
        >
          <el-input
            v-model="teamCodeInput"
            type="textarea"
            :rows="3"
            :placeholder="t('importDialog.teamCodePlaceholder')"
            :disabled="state.importingTeamCode || state.decodingTeamCodeQr"
          />
        </el-form-item>
        <template v-if="coverMode">
          <el-form-item :label="t('importDialog.coverTheme')">
            <el-select
              v-model="coverTheme"
              popper-class="onmyoji-flow-popper"
              :disabled="state.importingTeamCode"
              :aria-label="t('importDialog.coverTheme')"
            >
              <el-option
                v-for="item in coverThemes"
                :key="item.id"
                :label="item.name"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
          <el-form-item
            v-if="!batchRows.length"
            :label="t('importDialog.coverTitle')"
          >
            <el-input
              v-model="coverTitle"
              :aria-label="t('importDialog.coverTitle')"
              :placeholder="t('importDialog.useTeamName')"
              maxlength="20"
              :disabled="state.importingTeamCode"
              clearable
            />
          </el-form-item>
          <el-form-item :label="t('importDialog.coverSubtitle')">
            <el-input
              v-model="coverSubtitle"
              :aria-label="t('importDialog.coverSubtitle')"
              :placeholder="t('importDialog.coverSubtitleExample')"
              maxlength="20"
              :disabled="state.importingTeamCode"
              clearable
            />
          </el-form-item>
        </template>
        <el-form-item
          v-if="importSource === 'teamCode' && layout === 'portrait'"
          label="阵容模板"
          class="formation-template-select"
        >
          <el-select
            popper-class="onmyoji-flow-popper"
            :model-value="teamTemplates.selectedId.value"
            :disabled="state.importingTeamCode"
            @change="teamTemplates.chooseForImport"
          >
            <el-option label="不使用模板" value="" />
            <el-option
              v-for="item in teamTemplates.templates.value"
              :key="item.id"
              :label="item.name"
              :value="item.id"
            />
          </el-select>
          <el-button
            text
            :disabled="state.importingTeamCode"
            @click="teamTemplates.openManager"
            >管理模板</el-button
          >
          <p v-if="!batchRows.length && hasTeamQr" class="team-template-tip">
            {{ t("importDialog.templateQrTip") }}
          </p>
        </el-form-item>
        <el-form-item
          v-if="
            importSource === 'teamCode' &&
            layout === 'portrait' &&
            hasPresentationOptions &&
            teamTemplateGraph
          "
          :label="t('importDialog.format')"
          class="guide-mode"
        >
          <TeamPresentationOptions
            :key="teamTemplates.selectedId.value"
            v-model="guidePresentation"
            :graph="teamTemplateGraph"
            :data="comparisonData ?? undefined"
            :disabled="state.importingTeamCode"
          />
          <p v-if="guideMode === 'suggested'" class="team-template-tip">
            {{ t("importDialog.speedHint") }}
          </p>
          <el-button
            v-if="templateAuthoringEnabled && !savingStyle"
            link
            type="primary"
            class="save-display"
            :disabled="state.importingTeamCode"
            @click="startSaveStyle"
            >存为新模板</el-button
          >
          <div v-else-if="templateAuthoringEnabled" class="save-style">
            <el-input
              v-model="styleName"
              aria-label="新模板名称"
              maxlength="80"
              :disabled="state.importingTeamCode"
              @keyup.enter="saveStyle"
              @keyup.esc.stop="savingStyle = false"
            />
            <el-button
              size="small"
              :disabled="!styleName.trim() || state.importingTeamCode"
              @click="saveStyle"
              >保存</el-button
            >
            <el-button link @click="savingStyle = false">取消</el-button>
          </div>
        </el-form-item>
        <el-form-item
          v-if="importSource === 'teamCode' && !coverMode && !linkedBatch"
          :label="t('importDialog.validation')"
        >
          <el-checkbox
            v-model="teamCodeValidationEnabled"
            :disabled="state.importingTeamCode"
          >
            {{ t("importDialog.formationValidation") }}
          </el-checkbox>
          <span class="team-template-tip team-placement-tip">{{
            t("importDialog.teamAppend")
          }}</span>
        </el-form-item>
      </el-form>
      <section
        v-if="hasTeamCodePreview"
        ref="teamCodePreviewRegion"
        class="team-code-preview-pane"
        :aria-busy="teamCodePreviewLoading"
      >
        <div v-if="teamCodePreview">
          <template v-if="comparisonData && resolvedGuide">
            <div class="preview-choice" role="group" aria-label="预览内容">
              <button
                type="button"
                :aria-pressed="!compareVisible"
                @click="compareVisible = false"
              >
                成图预览
              </button>
              <button
                type="button"
                :aria-pressed="compareVisible"
                @click="compareVisible = true"
              >
                原码对照
              </button>
            </div>
            <TeamGuideComparison
              v-if="compareVisible"
              :data="comparisonData"
              :presentation="resolvedGuide"
              :graph="teamCodePreview"
            />
          </template>
          <TeamTemplatePreview
            v-if="!comparisonData || !compareVisible"
            :graph="teamCodePreview"
          />
        </div>
        <p v-else role="status">{{ t("importDialog.batchReading") }}</p>
      </section>
      <TeamBatchPreview
        v-if="batchRows.length"
        v-model:skip-failures="batchSkipFailures"
        :linked="linkedBatch"
        :cover="coverMode"
        @role="setRole"
        :rows="batchRows"
        :default-title="getBatchDefaultTitle"
        :ready-count="batchReadyCount"
        :failed-count="batchFailedCount"
        :pending="batchPending"
        :can-confirm="canConfirmBatch"
        :applying="state.importingTeamCode"
        @title="updateBatchTitle"
        @retry="retryBatchRow"
        @remove="removeBatchRow"
        @move="moveBatchRow"
        @cancel="state.showImportDialog = false"
        @confirm="confirmBatch"
        @linked-confirm="handleLinkedImport"
      />
      <template #footer>
        <el-button
          class="flow-action team-code-preview-button"
          v-if="importSource === 'teamCode' && !batchRows.length"
          v-show="!linkedBatch"
          :loading="teamCodePreviewLoading"
          :disabled="
            state.importingTeamCode ||
            state.decodingTeamCodeQr ||
            !teamCodeInput.trim()
          "
          @click="showImportPreview"
        >
          {{ hasTeamCodePreview ? "查看预览" : t("flow.image.preview") }}
        </el-button>
        <span v-show="!batchRows.length" class="dialog-footer">
          <el-button
            :disabled="state.importingTeamCode"
            @click="state.showImportDialog = false"
          >
            {{ t("common.cancel") }}
          </el-button>
          <el-button
            v-if="importSource === 'json'"
            type="primary"
            @click="triggerJsonFileImport"
          >
            {{ t("importDialog.chooseJson") }}
          </el-button>
          <el-button
            v-else
            v-show="!batchRows.length && !linkedBatch"
            type="primary"
            :loading="state.importingTeamCode"
            :disabled="state.decodingTeamCodeQr"
            @click="handleTeamCodeImport"
          >
            {{
              coverMode
                ? t("importDialog.makeCover")
                : t("importDialog.importTeamCode")
            }}
          </el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 素材管理对话框 -->
    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-model="state.showAssetManagerDialog"
      :title="t('assetManager')"
      width="760px"
    >
      <div class="asset-manager-actions">
        <el-select
          v-model="assetManagerLibrary"
          popper-class="onmyoji-flow-popper"
          :aria-label="t('flow.property.label.assetType')"
        >
          <el-option
            v-for="library in assetLibraries"
            :key="library.id"
            :value="library.id"
            :label="t('assetLibrary.' + library.id)"
          />
        </el-select>
        <input
          ref="assetUploadInputRef"
          type="file"
          accept="image/*"
          class="asset-upload-input"
          @change="handleAssetManagerUpload"
        />
        <el-button
          class="flow-action"
          size="small"
          @click="triggerAssetManagerUpload"
        >
          {{ t("assetManager.uploadCurrent") }}
        </el-button>
      </div>

      <div
        class="asset-manager-grid"
        v-if="getManagedAssets(assetManagerLibrary).length"
      >
        <div
          v-for="item in getManagedAssets(assetManagerLibrary)"
          :key="item.id || `${item.name}-${item.avatar}`"
          class="asset-manager-item"
        >
          <div
            class="asset-manager-image"
            :style="{
              backgroundImage: `url('${resolveAssetUrl(item.avatar)}')`,
            }"
          />
          <div class="asset-manager-name">{{ item.name }}</div>
          <el-button
            size="small"
            text
            type="danger"
            @click="removeManagedAsset(assetManagerLibrary, item)"
          >
            {{ t("common.delete") }}
          </el-button>
        </div>
      </div>
      <el-empty
        v-if="getManagedAssets(assetManagerLibrary).length === 0"
        :image-size="78"
        :description="
          t('assetManager.empty', {
            label: t('assetLibrary.' + assetManagerLibrary),
          })
        "
      />
    </el-dialog>

    <!-- 规则管理对话框 -->
    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-model="state.showRuleManagerDialog"
      :title="t('ruleManager')"
      width="870px"
    >
      <div class="rule-manager-actions">
        <el-button
          class="flow-action"
          v-if="ruleManagerTab === 'rules'"
          size="small"
          @click="addExpressionRule"
          >{{ t("ruleManager.addRule") }}</el-button
        >
        <el-button
          class="flow-action"
          v-if="ruleManagerTab === 'variables'"
          size="small"
          @click="addRuleVariable"
          >{{ t("ruleManager.addVariable") }}</el-button
        >
        <el-button size="small" @click="triggerRuleBundleImport">{{
          t("ruleManager.importBundle")
        }}</el-button>
        <el-button size="small" @click="exportRuleBundle">{{
          t("ruleManager.exportBundle")
        }}</el-button>
        <input
          ref="ruleBundleImportInputRef"
          type="file"
          accept=".json,application/json"
          class="asset-upload-input"
          @change="handleRuleBundleImport"
        />
      </div>
      <el-tabs v-model="ruleManagerTab" class="rule-manager-tabs">
        <el-tab-pane :label="t('ruleManager.tab.rules')" name="rules">
          <div v-if="ruleConfigDraft.expressionRules.length" class="rule-list">
            <section
              v-for="(row, idx) of ruleConfigDraft.expressionRules"
              :key="idx"
              class="rule-entry"
            >
              <div class="rule-heading">
                <el-switch
                  v-model="row.enabled"
                  size="small"
                  :aria-label="t('ruleManager.column.enabled') + ' ' + row.id"
                />
                <strong>{{ row.message }}</strong>
                <el-button
                  size="small"
                  text
                  type="primary"
                  @click="openExpressionRuleEditor(idx)"
                  >{{ t("common.edit") }}</el-button
                >
                <el-button
                  size="small"
                  text
                  type="danger"
                  @click="removeExpressionRule(idx)"
                  >{{ t("common.delete") }}</el-button
                >
              </div>
              <div class="rule-details">
                <el-select
                  popper-class="onmyoji-flow-popper"
                  v-model="row.severity"
                  :aria-label="t('ruleManager.column.severity')"
                  size="small"
                  :class="[
                    'severity-select',
                    'severity-select--' + row.severity,
                  ]"
                >
                  <el-option
                    v-for="s in ['warning', 'error', 'info']"
                    :key="s"
                    :label="t('ruleSeverity.' + s)"
                    :value="s"
                  />
                </el-select>
                <el-select
                  popper-class="onmyoji-flow-popper"
                  v-model="row.scopeKind"
                  :aria-label="t('ruleManager.column.scope')"
                  size="small"
                >
                  <el-option
                    v-for="s in ['team', 'shikigami']"
                    :key="s"
                    :label="t('ruleScope.' + s)"
                    :value="s"
                  />
                </el-select>
                <small>{{ row.id }}</small>
              </div>
              <code :title="row.condition">{{ row.condition }}</code>
            </section>
          </div>
          <el-empty
            v-else
            :image-size="66"
            :description="t('ruleManager.emptyRules')"
          />
        </el-tab-pane>
        <el-tab-pane :label="t('ruleManager.tab.variables')" name="variables">
          <div class="variable-list">
            <div
              v-for="(item, index) in ruleConfigDraft.ruleVariables"
              :key="index"
              class="variable-item"
            >
              <el-form-item
                :label="t('ruleManager.variable.key')"
                class="variable-key"
              >
                <el-input
                  v-model="item.key"
                  :placeholder="t('ruleManager.variable.keyPlaceholder')"
                />
              </el-form-item>
              <el-form-item
                :label="t('ruleManager.variable.value')"
                class="variable-value"
              >
                <el-input
                  v-model="item.value"
                  type="textarea"
                  :rows="2"
                  :placeholder="t('ruleManager.variable.valuePlaceholder')"
                />
              </el-form-item>
              <el-button
                size="small"
                text
                type="danger"
                @click="removeRuleVariable(index)"
                >{{ t("common.delete") }}</el-button
              >
            </div>
            <el-empty
              v-if="ruleConfigDraft.ruleVariables.length === 0"
              :description="t('ruleManager.emptyVariables')"
            />
          </div>
        </el-tab-pane>

        <el-tab-pane :label="t('ruleManager.tab.docs')" name="docs">
          <div class="rule-docs">
            <h4>{{ t("ruleManager.docs.scope") }}</h4>
            <pre>{{ ruleScopeDoc }}</pre>
            <h4>{{ t("ruleManager.docs.context") }}</h4>
            <pre>{{ ruleContextDoc }}</pre>
            <h4>{{ t("ruleManager.docs.syntax") }}</h4>
            <pre>{{ ruleSyntaxDoc }}</pre>
            <h4>{{ t("ruleManager.docs.functions") }}</h4>
            <pre>{{ ruleFunctionDoc }}</pre>
            <h4>{{ t("ruleManager.docs.examples") }}</h4>
            <pre>{{ ruleExamplesDoc }}</pre>
          </div>
        </el-tab-pane>
      </el-tabs>
      <template #footer>
        <div class="rule-footer">
          <el-button size="small" text @click="restoreDefaultRuleConfig">{{
            t("ruleManager.restoreDefault")
          }}</el-button>
          <el-button size="small" text @click="reloadRuleManagerDraft">{{
            t("ruleManager.reload")
          }}</el-button>
          <span></span>
          <el-button @click="state.showRuleManagerDialog = false">{{
            t("common.close")
          }}</el-button>
          <el-button type="primary" @click="applyRuleManagerConfig">{{
            t("ruleManager.apply")
          }}</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      class="onmyoji-flow-dialog tool-dialog"
      v-model="ruleEditorVisible"
      @closed="cancelRuleEditor"
      :title="t('ruleEditor.title')"
      width="640px"
    >
      <el-form
        v-if="ruleEditorDraft"
        label-width="96px"
        class="rule-editor-form"
      >
        <el-form-item :label="t('ruleEditor.enabled')">
          <el-switch v-model="ruleEditorDraft.enabled" />
        </el-form-item>
        <el-form-item :label="t('ruleEditor.id')">
          <el-input
            v-model="ruleEditorDraft.id"
            :placeholder="t('ruleEditor.idPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('ruleEditor.severity')">
          <el-select
            popper-class="onmyoji-flow-popper"
            v-model="ruleEditorDraft.severity"
            :class="[
              'severity-select',
              `severity-select--${ruleEditorDraft.severity || 'warning'}`,
            ]"
            style="width: 100%"
          >
            <el-option :label="t('ruleSeverity.warning')" value="warning" />
            <el-option :label="t('ruleSeverity.error')" value="error" />
            <el-option :label="t('ruleSeverity.info')" value="info" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('ruleEditor.scope')">
          <el-select
            popper-class="onmyoji-flow-popper"
            v-model="ruleEditorDraft.scopeKind"
            style="width: 100%"
          >
            <el-option :label="t('ruleScope.team')" value="team" />
            <el-option :label="t('ruleScope.shikigami')" value="shikigami" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('ruleEditor.code')">
          <el-input
            v-model="ruleEditorDraft.code"
            :placeholder="t('ruleEditor.codePlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('ruleEditor.condition')">
          <el-input
            v-model="ruleEditorDraft.condition"
            type="textarea"
            :rows="3"
            :placeholder="t('ruleEditor.conditionPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('ruleEditor.message')">
          <el-input
            v-model="ruleEditorDraft.message"
            :placeholder="t('ruleEditor.messagePlaceholder')"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="cancelRuleEditor">{{
            t("common.cancel")
          }}</el-button>
          <el-button type="primary" @click="saveRuleEditor">{{
            t("common.save")
          }}</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
  <TeamTemplateDialogs
    v-if="
      teamTemplates.managerVisible.value ||
      (allowTemplateTools && teamTemplates.captureVisible.value)
    "
    :controller="teamTemplates"
    :authoring="allowTemplateTools"
    :choosing-theme="choosingTemplateTheme"
    :builtins-only="choosingTemplateTheme && project?.layout !== 'portrait'"
    @choose-theme="themeDraft = $event"
    @use-template="useSelectedTemplate"
  />
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { ElDropdown, ElDropdownItem, ElDropdownMenu } from "element-plus";
import updateLogs from "../data/updateLog.json";
import { useFilesStore } from "@/ts/useStore";
import { useGlobalMessage } from "@/ts/useGlobalMessage";
import { getLogicFlowInstance, useLogicFlowScope } from "@/ts/useLogicFlow";
import { useCanvasSettings } from "@/ts/useCanvasSettings";
import { useSafeI18n } from "@/ts/useSafeI18n";
import type { Pinia } from "pinia";
import {
  ArrowDown,
  Download,
  Collection,
  Finished,
  TopRight,
  Grid,
  Crop,
  Aim,
} from "@element-plus/icons-vue";
import type { LongContentController } from "./composables/useLongContent";
import type { ContentKind } from "@/types/longContent";
import { defaultAuthorName } from "@/utils/longContentLibrary";
import ThemeGallery from "./flow/ThemeGallery.vue";
import type { DojoProject } from "@/types/dojo";
import EditorSettings from "./flow/EditorSettings.vue";
import { resolveAssetUrl } from "@/utils/assetUrl";
import { applyAssetThemeToCurrentFile } from "@/utils/assetTheme";
import {
  type NodeCreateSizeConfig,
  normalizeNodeCreateSizeConfig,
  writeNodeCreateSizeConfig,
} from "@/utils/nodeCreateSizeConfig";
import { useToolbarImportExportCommands } from "@/components/composables/useToolbarImportExportCommands";
import { useToolbarAssetManagement } from "@/components/composables/useToolbarAssetManagement";
import { useToolbarRuleManagement } from "@/components/composables/useToolbarRuleManagement";
import { useToolbarWorkspaceCommands } from "@/components/composables/useToolbarWorkspaceCommands";
import { useToolbarDialogState } from "@/components/composables/useToolbarDialogState";
import { useToolbarCanvasRefresh } from "@/components/composables/useToolbarCanvasRefresh";
import type { GuidePresentation, TeamTemplate } from "@/types/teamTemplate";
import {
  guideCapabilities,
  resolvePresentation,
} from "@/utils/guidePresentation";
import { templateAuthoringEnabled } from "@/utils/templateAuthoring";
import { useTeamTemplates } from "@/components/composables/useTeamTemplates";
import { useTeamBatchImport } from "@/components/composables/useTeamBatchImport";
import SnapshotPanel from "./flow/SnapshotPanel.vue";
import TeamBatchPreview from "@/components/templates/TeamBatchPreview.vue";
import TeamOutputTabs from "@/components/templates/TeamOutputTabs.vue";
import DojoInputs from "@/components/templates/DojoInputs.vue";
import { useTeamOutput } from "@/components/composables/useTeamOutput";
import { isOriginalDesign } from "@/configs/originals";
import TeamPresentationOptions from "@/components/templates/TeamPresentationOptions.vue";
import TeamTemplateDialogs from "@/components/templates/TeamTemplateDialogs.vue";
import TeamTemplatePreview from "@/components/templates/TeamTemplatePreview.vue";
import TeamGuideComparison from "@/components/templates/TeamGuideComparison.vue";

const props = withDefaults(
  defineProps<{
    isEmbed?: boolean;
    content?: LongContentController;
    project?: DojoProject;
    piniaInstance?: Pinia;
  }>(),
  {
    isEmbed: false,
  },
);
const emit = defineEmits<{
  "use-template": [template: TeamTemplate];
  "choose-theme": [id: string];
  "content-applied": [kind: ContentKind];
  "locate-export-issue": [fileId: string, nodeId: string];
}>();

const filesStore = props.piniaInstance
  ? useFilesStore(props.piniaInstance)
  : useFilesStore();
const logicFlowScope = useLogicFlowScope();
filesStore.bindLogicFlowScope(logicFlowScope);
const contactImageUrl = resolveAssetUrl("/assets/Other/Contact.png") as string;
const { showMessage } = useGlobalMessage();
const { selectionEnabled, snapGridEnabled, snaplineEnabled } =
  useCanvasSettings();
const canvasTools = [
  { key: "selection", icon: Crop, value: selectionEnabled },
  { key: "snapGrid", icon: Grid, value: snapGridEnabled },
  { key: "snapline", icon: Aim, value: snaplineEnabled },
] as const;

type SupportedLocale = "zh" | "ja" | "en";
const LOCALE_STORAGE_KEY = "yys-editor.locale";
const normalizeLocale = (input: unknown): SupportedLocale => {
  const value =
    typeof input === "string" ? input.trim().toLowerCase().split("-")[0] : "";
  if (value === "ja" || value === "en") {
    return value;
  }
  return "zh";
};
const safeI18n = useSafeI18n();
const t = safeI18n.t;
const getLocale =
  typeof (safeI18n as any).getLocale === "function"
    ? (safeI18n as any).getLocale
    : () => "zh";
const setLocale =
  typeof (safeI18n as any).setLocale === "function"
    ? (safeI18n as any).setLocale
    : (_nextLocale: string) => {};

const currentLanguage = ref<SupportedLocale>(normalizeLocale(getLocale()));

const languageOptions = computed(() => [
  { value: "zh" as const, label: t("locale.zh") },
  { value: "ja" as const, label: t("locale.ja") },
  { value: "en" as const, label: t("locale.en") },
]);

const handleLanguageChange = (nextLocale: SupportedLocale) => {
  const normalized = normalizeLocale(nextLocale);
  currentLanguage.value = normalized;
  setLocale(normalized);
  localStorage.setItem(LOCALE_STORAGE_KEY, normalized);
};

// 定义响应式数据
const state = reactive({
  previewImage: null, // 用于存储预览图像的数据URL
  previewVisible: false, // 控制预览弹窗的显示状态
  showPreferences: false,
  showUpdateLogDialog: false, // 控制更新日志对话框的显示状态
  showFeedbackFormDialog: false, // 控制反馈表单对话框的显示状态
  showDataPreviewDialog: false, // 控制数据预览对话框的显示状态
  showImportDialog: false, // 控制导入来源对话框
  importingTeamCode: false, // 阵容码导入中
  decodingTeamCodeQr: false, // 阵容码二维码识别中
  showAssetManagerDialog: false, // 控制素材管理对话框的显示状态
  showRuleManagerDialog: false, // 控制规则管理对话框的显示状态
  previewDataContent: "", // 存储预览的数据内容
  applyingThemeToCurrent: false,
});
const importSource = ref<"json" | "teamCode">("json");
const {
  layout,
  choose: chooseLayout,
  suggestDojo,
  direct: directTeam,
  autoDojo,
  dojo: linkedBatch,
  cover: coverMode,
  coverTitle,
  coverSubtitle,
  coverTheme,
} = useTeamOutput(
  () => state.showImportDialog && importSource.value === "teamCode",
);
const teamCodeInput = ref("");
const teamCodeValidationEnabled = ref(false);
const guidePresentation = ref<GuidePresentation>({});
const teamCodeQrInputRef = ref<HTMLInputElement | null>(null);
const {
  watermark,
  showUpdateLog,
  showFeedbackForm,
  openPreferences,
  aiSettingsTarget,
  openAISettings,
  applyWatermarkSettings,
} = useToolbarDialogState({
  state,
});
const {
  assetLibraries,
  assetManagerLibrary,
  assetUploadInputRef,
  mountAssetManagement,
  disposeAssetManagement,
  openAssetManager,
  getManagedAssets,
  triggerAssetManagerUpload,
  handleAssetManagerUpload,
  removeManagedAsset,
} = useToolbarAssetManagement({
  state,
  showMessage,
});
const {
  ruleBundleImportInputRef,
  ruleManagerTab,
  ruleConfigDraft,
  ruleEditorVisible,
  ruleEditorDraft,
  ruleScopeDoc,
  ruleContextDoc,
  ruleSyntaxDoc,
  ruleFunctionDoc,
  ruleExamplesDoc,
  openRuleManager,
  addExpressionRule,
  addRuleVariable,
  exportRuleBundle,
  triggerRuleBundleImport,
  reloadRuleManagerDraft,
  applyRuleManagerConfig,
  restoreDefaultRuleConfig,
  handleRuleBundleImport,
  openExpressionRuleEditor,
  removeExpressionRule,
  removeRuleVariable,
  cancelRuleEditor,
  saveRuleEditor,
} = useToolbarRuleManagement({
  state,
  showMessage,
});

const { refreshLogicFlowCanvas } = useToolbarCanvasRefresh({
  filesStore,
  logicFlowScope,
});
const teamTemplates = useTeamTemplates({
  filesStore,
  logicFlowScope,
  showMessage,
  refreshLogicFlowCanvas: () => {
    if (props.isEmbed) return refreshLogicFlowCanvas();
    // The standalone tab watcher already renders the graph. Do not clear and
    // render a second time after the user has started editing it.
    const id = filesStore.activeFileId;
    void nextTick(() => {
      if (filesStore.activeFileId !== id) return;
      const lf = getLogicFlowInstance(logicFlowScope);
      if (lf?.graphModel?.nodes.length) {
        lf.fitView(76, 30);
        filesStore.updateTab(id);
      }
    });
  },
  formationValidation: () => teamCodeValidationEnabled.value,
  guideMode: () => guideMode.value,
  presentation: () => guidePresentation.value,
});

const savingStyle = ref(false);
const styleName = ref("");
function startSaveStyle() {
  styleName.value =
    (teamTemplates.selectedTemplate.value?.name || "阵容") + " · 自定义";
  savingStyle.value = true;
}
function saveStyle() {
  if (
    !state.importingTeamCode &&
    savingStyle.value &&
    teamTemplates.saveImportStyle(styleName.value)
  )
    savingStyle.value = false;
}
const teamTemplateGraph = computed(
  () => teamTemplates.selectedTemplate.value?.graph,
);
const resolvedGuide = computed(() =>
  teamTemplateGraph.value
    ? resolvePresentation(teamTemplateGraph.value, guidePresentation.value)
    : undefined,
);
const guideMode = computed(() => resolvedGuide.value?.mode ?? "original");
const compareVisible = ref(false);
const hasPresentationOptions = computed(() => {
  if (!teamTemplateGraph.value) return false;
  const capabilities = guideCapabilities(teamTemplateGraph.value);
  return (
    capabilities.mode ||
    capabilities.names ||
    capabilities.suits ||
    capabilities.details
  );
});
const hasTeamQr = computed(
  () =>
    (guideMode.value === "original" ||
      !resolvedGuide.value?.rules?.hidden?.includes("qr")) &&
    teamTemplateGraph.value?.nodes.some(
      (node) => node.properties.templateBinding?.kind === "teamQr",
    ),
);
watch(
  [teamTemplates.selectedTemplate, () => state.showImportDialog],
  ([template]) => {
    savingStyle.value = false;
    compareVisible.value = false;
    guidePresentation.value = { ...template?.presentation };
  },
  { immediate: true, flush: "sync" },
);
const { loadExample, handleResetWorkspace, handleClearCanvas } =
  useToolbarWorkspaceCommands({
    filesStore,
    logicFlowScope,
    showMessage,
    refreshLogicFlowCanvas,
  });

const savePreferences = (draft: {
  language: SupportedLocale;
  controls: boolean[];
  sizes?: NodeCreateSizeConfig;
  watermark: typeof watermark;
}) => {
  if (draft.language !== currentLanguage.value)
    handleLanguageChange(draft.language);
  canvasTools.forEach((control, index) => {
    control.value.value = draft.controls[index];
  });
  if (draft.sizes) writeNodeCreateSizeConfig(draft.sizes);
  if (themeDraft.value !== undefined) emit("choose-theme", themeDraft.value);
  Object.assign(watermark, draft.watermark);
  applyWatermarkSettings();
};

const applyThemeToCurrentCanvas = (config: NodeCreateSizeConfig) => {
  const logicFlowInstance = getLogicFlowInstance(logicFlowScope);
  if (!logicFlowInstance) {
    showMessage("error", t("nodeSize.message.applyCurrentFailed"));
    return;
  }
  if (!config.assetThemeEnabled) return;
  state.applyingThemeToCurrent = true;
  try {
    applyAssetThemeToCurrentFile(logicFlowInstance as any, {
      config: normalizeNodeCreateSizeConfig(config),
    });
    filesStore.updateTab(filesStore.activeFileId);
    refreshLogicFlowCanvas();
    showMessage("success", t("nodeSize.message.applyCurrentSuccess"));
  } finally {
    state.applyingThemeToCurrent = false;
  }
};

onMounted(() => {
  mountAssetManagement();
});

onBeforeUnmount(() => {
  disposeAssetManagement();
  resetTeamBatch();
});

const {
  handleExport,
  handlePreviewData,
  copyDataToClipboard,
  openImportDialog,
  triggerJsonFileImport,
  triggerTeamCodeQrImport,
  handleTeamCodeImport,
  handleTeamCodePreview,
  clearTeamCodePreview,
  teamCodePreview,
  comparisonData,
  teamCodePreviewLoading,
  handleTeamCodeQrImport,
  handleTeamCodePaste,
  pasteTeamCodeFromClipboard,
  readingClipboard,
  handleTeamBatchImport,
  handleLinkedImport,
  prepareCapture,
  snapshot,
  downloadPages,
  downloadImage,
  handleClose,
} = useToolbarImportExportCommands({
  prepareTeamCodeImport: teamTemplates.prepareTeamCodeImport,
  videoCover: () =>
    coverMode.value
      ? {
          theme: coverTheme.value,
          title: batchRows.value.length ? "" : coverTitle.value,
          subtitle: coverSubtitle.value,
        }
      : undefined,
  teamCodePreviewStyle: () => [
    teamTemplateGraph.value,
    guidePresentation.value,
    layout.value,
    coverTheme.value,
    coverTitle.value,
    coverSubtitle.value,
  ],
  handleMultipleTeamCodeQrFiles: (files): boolean =>
    selectTeamBatchFiles(files, undefined, linkedBatch.value),
  state,
  filesStore,
  logicFlowScope,
  importSource,
  teamCodeInput,
  teamCodeValidationEnabled,
  teamCodeQrInputRef,
  defaultAuthorName: props.content
    ? () => defaultAuthorName(props.content!.library)
    : undefined,
  watermark,
  showMessage,
  refreshLogicFlowCanvas,
});

const snapshotBlocked = computed(() => !!snapshot.missingImages.value.length);
function locateExportIssue(nodeId: string) {
  const fileId = snapshot.shown.value;
  state.previewVisible = false;
  emit("locate-export-issue", fileId, nodeId);
}

const allowTemplateTools = computed(
  () => !props.isEmbed || templateAuthoringEnabled,
);
const activeTheme = computed(
  () =>
    (props.project?.layout === "portrait" &&
      props.project.customTemplate?.id) ||
    props.project?.theme ||
    "",
);
const choosingTemplateTheme = computed(
  () => state.showPreferences && props.project?.layout !== "dojo",
);
const themeDraft = ref<string>();
watch(
  () => state.showPreferences,
  () => {
    themeDraft.value = undefined;
  },
  { flush: "sync" },
);
watch(
  () => filesStore.activeFileId,
  () => {
    // Editing a copy opens its own tab. Never apply the old tab's settings there.
    if (state.showPreferences) state.showPreferences = false;
  },
);
function manageThemes() {
  teamTemplates.openManager();
  const id = themeDraft.value ?? activeTheme.value;
  if (teamTemplates.templates.value.some((t) => t.id === id))
    teamTemplates.managerId.value = id;
}
const contentTarget = ref<ContentKind | "theme">();
function openContentSettings(kind?: ContentKind | "theme") {
  contentTarget.value = kind;
  openPreferences();
}

const openWorkspaceFile = triggerJsonFileImport;
defineExpose({
  openWorkspaceFile,
  openContentSettings,
  userTemplates: teamTemplates.userTemplates,
  isDesignTab: teamTemplates.isDesignTab,
  openAISettings,
  previewTeamTemplate: teamTemplates.openTrial,
});

function useSelectedTemplate() {
  const template = teamTemplates.selectedTemplate.value;
  if (!template) return;
  if (props.isEmbed) startTeamImport();
  else emit("use-template", template);
}

function startTeamImport() {
  // Choosing a template from a pending batch must retain its files, titles
  // and order. The manager can also launch an import by itself.
  if (!state.showImportDialog) {
    openImportDialog();
    directTeam.value = true;
  }
  importSource.value = "teamCode";
}

const {
  rows: batchRows,
  skipFailures: batchSkipFailures,
  readyCount: batchReadyCount,
  failedCount: batchFailedCount,
  pending: batchPending,
  canConfirm: canConfirmBatch,
  getDefaultTitle: getBatchDefaultTitle,
  selectFiles: selectTeamBatchFiles,
  addCode: addBatchCode,
  configCount,
  battleCount,
  linkedPair,
  roleMismatch,
  autoGroup,
  setRole,
  updateTitle: updateBatchTitle,
  retry: retryBatchRow,
  remove: removeBatchRow,
  move: moveBatchRow,
  confirm: confirmBatch,
  reset: resetTeamBatch,
} = useTeamBatchImport({
  isActive: () => state.showImportDialog && importSource.value === "teamCode",
  isImporting: () => state.importingTeamCode,
  isDecodingSingleQr: () => state.decodingTeamCodeQr,
  formationValidation: () => teamCodeValidationEnabled.value,
  apply: handleTeamBatchImport,
});
const handleOutputPaste = (event: ClipboardEvent) => {
  if (
    linkedBatch.value &&
    !event.defaultPrevented &&
    !(
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    )
  ) {
    const text = event.clipboardData?.getData("text/plain").trim();
    if (text?.startsWith("#TA#") && text.length > 4) {
      event.preventDefault();
      addBatchCode(text);
      return;
    }
  }
  return handleTeamCodePaste(event);
};
watch([batchPending, linkedPair], ([pending, pair]) => {
  if (!pending && pair) suggestDojo();
});
watch(
  layout,
  (value) => {
    if (!state.showImportDialog || importSource.value !== "teamCode") return;
    if (value === "dojo") {
      clearTeamCodePreview();
      if (
        !batchRows.value.length &&
        teamCodeInput.value.trim().startsWith("#TA#")
      ) {
        addBatchCode(teamCodeInput.value);
        teamCodeInput.value = "";
      }
    }
  },
  { flush: "sync" },
);
const coverThemes = computed(() =>
  teamTemplates.templates.value
    .filter((item) => isOriginalDesign(item.id))
    .map(({ id, name }) => ({ id, name })),
);
const teamCodePreviewRegion = ref<HTMLElement | null>(null);
const hasTeamCodePreview = computed(
  () =>
    !linkedBatch.value &&
    !batchRows.value.length &&
    !!(teamCodePreview?.value || teamCodePreviewLoading?.value),
);
const showImportPreview = async () => {
  if (!hasTeamCodePreview.value) await handleTeamCodePreview();
  await nextTick();
  teamCodePreviewRegion.value?.scrollIntoView?.({ block: "start" });
};
watch(
  () => batchRows.value.length,
  (count) => {
    if (count) clearTeamCodePreview();
  },
  { flush: "sync" },
);
</script>

<style scoped>
.theme-hint {
  margin: 0 0 10px;
  font-size: var(--flow-small, 12px);
  color: var(--el-text-color-secondary);
}
.theme-management svg {
  width: 14px;
  height: 14px;
  margin-inline-start: 6px;
}

:global(.team-import-dialog.el-dialog) {
  display: flex;
  flex-direction: column;
  max-height: 88vh;
  max-height: 88dvh;
  margin-bottom: 0;
}
:global(.team-import-dialog--batch .el-dialog__footer) {
  display: none;
}
:global(.team-import-dialog .el-dialog__body) {
  min-height: 0;
  overflow-y: auto;
}
.team-code-preview-button {
  float: left;
}
.save-display {
  margin-top: 6px;
}
.save-style {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 6px;
  margin-top: 8px;
}
.save-style .el-button {
  margin: 0;
}
.team-code-preview-pane {
  min-width: 0;
}
.preview-choice {
  display: flex;
  position: sticky;
  top: 0;
  z-index: 3;
  background: var(--el-bg-color, #fff);
  padding: 0 0 8px;
}
.preview-choice button {
  flex: 1;
  border: 1px solid var(--el-border-color);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-regular);
  font: inherit;
  font-size: 14px;
  min-height: 38px;
  cursor: pointer;
}
.preview-choice button:first-child {
  border-radius: 6px 0 0 6px;
}
.preview-choice button:last-child {
  border-radius: 0 6px 6px 0;
}
.preview-choice button[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
  font-weight: 600;
}
.team-code-preview-pane :deep(.template-preview-canvas) {
  height: clamp(320px, 62vh, 650px);
}
.team-code-preview-pane > p {
  display: grid;
  place-content: center;
  min-height: 180px;
  margin: 0;
  color: var(--el-text-color-regular);
}
@media (min-width: 800px) {
  :global(.team-import-dialog--preview .el-dialog__body) {
    display: grid;
    grid-template-columns: minmax(330px, 2fr) minmax(0, 3fr);
    align-items: start;
    gap: 20px;
  }
  .import-form:has(+ .team-code-preview-pane) {
    position: sticky;
    top: 0;
    max-height: calc(88dvh - 136px);
    overflow-y: auto;
  }
}
.team-template-tip {
  margin: 4px 0 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.5;
}
.team-placement-tip {
  margin: 0 0 0 10px;
}
.formation-template-select :deep(.el-select) {
  flex: 1;
  min-width: 120px;
}
.guide-mode .team-template-tip,
.guide-mode :deep(.presentation-options),
.formation-template-select .team-template-tip {
  width: 100%;
}
@media (max-width: 520px) {
  .import-form :deep(.el-form-item) {
    margin-bottom: 12px;
  }
  .import-form :deep(.el-form-item__content) {
    line-height: 1.55;
  }
  .team-code-qr-actions {
    gap: 5px;
  }
  .team-code-qr-actions .el-button {
    min-height: 38px;
  }
  .import-form :deep(.el-checkbox) {
    margin-right: 10px;
  }
  .import-form :deep(.el-checkbox__label) {
    font-size: 12px;
  }
  .import-form :deep(.el-form-item__label) {
    width: 69px !important;
    font-size: 12px;
  }
}
:global(.snapshot-dialog.el-dialog) {
  max-width: none;
  margin-bottom: 0;
}
@media (max-width: 780px) {
  :global(.snapshot-dialog.el-dialog) {
    padding: 10px;
  }
}
.batch-mode {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-bottom: 10px;
}
.batch-mode span {
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.batch-mode > .el-button {
  margin-inline-start: auto;
}
.batch-form :deep(.el-form-item) {
  margin-bottom: 9px;
}
.batch-advice {
  margin: 6px 0;
  color: var(--el-color-primary);
  font-size: 12px;
  line-height: 1.6;
}
.team-import-dialog--cover
  .team-code-preview-pane
  :deep(.template-preview-canvas) {
  height: clamp(210px, 38dvh, 345px);
}
:global(.team-import-dialog--linked .batch-footer) {
  position: sticky;
  bottom: 0;
  background: var(--el-bg-color);
  z-index: 2;
  padding-block: 8px;
}

.toolbar {
  position: fixed;
  inset: 0 0 auto;
  z-index: 100;
  height: 48px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 14px;
  box-sizing: border-box;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color);
}
.toolbar--embed {
  position: relative;
  inset: auto;
  min-height: 44px;
  height: auto;
  padding: 6px 8px;
  flex-wrap: wrap;
}
.toolbar-actions,
.export-action,
.canvas-shortcuts,
.canvas-shortcuts button {
  display: flex;
  align-items: center;
  gap: 3px;
}
.toolbar-actions {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.export-action {
  flex: none;
}
.toolbar:not(.toolbar--embed) .export-action::after {
  content: "";
  height: 20px;
  margin-left: 12px;
  border-right: 1px solid var(--el-border-color);
}
.toolbar--embed .export-action {
  order: 1;
}
.menu-trigger.el-button {
  font-size: var(--flow-text);
  height: 30px;
  color: var(--el-text-color-primary);
  margin: 0;
  padding: 0 11px;
}
.menu-trigger.el-button:hover,
.menu-trigger.el-button[aria-expanded="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.menu-caret {
  width: 11px;
  height: 11px;
  margin-left: 6px;
  color: var(--el-text-color-secondary);
}
.canvas-shortcuts {
  gap: 4px;
}
.canvas-shortcuts button {
  font-size: var(--flow-text);
  height: var(--flow-control);
  gap: 6px;
  padding: 0 10px;
  color: var(--el-text-color-secondary);
  border: 1px solid transparent;
  border-radius: var(--flow-radius);
  cursor: pointer;
  background: transparent;
}
.canvas-shortcuts button:hover {
  background: var(--el-fill-color-light);
}
.canvas-shortcuts button[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.canvas-shortcuts button[aria-pressed="true"]:hover {
  border-color: var(--el-color-primary-light-7);
}
.canvas-shortcuts svg,
.export-command svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.export-command.el-button {
  height: 30px;
  padding: 0 13px;
  font-weight: 550;
}
.export-command svg {
  margin-right: 6px;
}
@media (max-width: 920px) {
  .canvas-shortcuts button span {
    display: none;
  }
  .canvas-shortcuts button {
    padding: 0 7px;
  }
}
@media (max-width: 719px) {
  .toolbar {
    gap: 4px;
    padding: 0 8px;
  }
  .canvas-shortcuts {
    display: none;
  }
  .toolbar:not(.toolbar--embed) .export-action::after {
    margin-left: 6px;
  }
  .menu-trigger.el-button {
    padding-inline: 7px;
  }
  .toolbar-actions {
    gap: 0;
  }
  .export-command.el-button {
    padding-inline: 10px;
  }
}
@media (max-width: 410px) {
  .menu-caret {
    display: none;
  }
  .menu-trigger.el-button {
    padding-inline: 6px;
  }
  .toolbar--embed .toolbar-actions {
    flex: 0 1 auto;
    flex-wrap: wrap;
  }
}
@media (max-width: 359px) {
  .toolbar-actions {
    overflow-x: auto;
  }
}

.asset-manager-actions {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  justify-content: space-between;
  gap: 8px;
}
.asset-manager-actions :deep(.el-select) {
  width: min(50%, 188px);
}
.import-form {
  margin-top: 4px;
}

.team-code-qr-actions {
  width: 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.team-code-qr-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.team-code-qr-tip {
  width: 100%;
  line-height: 1.5;
  font-size: 12px;
  color: #606266;
}

.asset-upload-input {
  display: none;
}

.asset-manager-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.asset-manager-item {
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.asset-manager-image {
  width: 80px;
  height: 80px;
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
}

.asset-manager-name {
  width: 100%;
  text-align: center;
  font-size: 12px;
  color: #303133;
  word-break: break-all;
}

.rule-manager-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

:global(.tool-dialog.el-dialog) {
  display: flex;
  flex-direction: column;
  max-height: 85dvh;
  max-width: calc(100vw - 24px);
  margin-bottom: 0;
}
:global(.tool-dialog .el-dialog__body) {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
:global(.tool-dialog .el-dialog__footer) {
  border-top: 1px solid var(--el-border-color);
  margin-top: 12px;
}
.rule-manager-tabs {
  min-height: min(280px, 40dvh);
}
.rule-manager-actions .el-button,
.rule-heading .el-button,
.rule-footer .el-button {
  margin: 0;
}
.rule-heading,
.rule-details,
.rule-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.rule-footer {
  flex-wrap: wrap;
  justify-content: flex-end;
}
.rule-footer span {
  flex: 1;
}
.rule-entry {
  padding: 12px 0 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-regular);
}
.rule-entry:first-child {
  padding-top: 0;
}
.rule-entry:last-child {
  border-bottom: 0;
}
.rule-heading strong {
  flex: 1;
  font-size: var(--flow-text);
  font-weight: 600;
  min-width: 0;
  overflow-wrap: anywhere;
}
.rule-details {
  margin: 8px 0;
  flex-wrap: wrap;
}
.rule-details small {
  color: var(--el-text-color-secondary);
  font-size: var(--flow-small);
  overflow-wrap: anywhere;
}
.rule-details .el-select {
  width: 112px;
  max-width: 46%;
}
.rule-entry code {
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-light);
  padding: 8px 10px;
  font-size: var(--flow-small);
  border-radius: var(--flow-radius);
}
.variable-list {
  display: grid;
  gap: 8px;
}
@media (max-width: 640px) {
  .rule-footer {
    gap: 2px;
    justify-content: space-between;
  }
  .rule-footer span {
    display: none;
  }
  .rule-footer .el-button,
  .rule-manager-actions .el-button,
  .rule-heading .el-button {
    padding: 0 6px;
  }
  .rule-heading {
    align-items: flex-start;
    gap: 4px;
  }
}
.flow-contact {
  display: grid;
  place-items: center;
  gap: 12px;
}
.flow-contact img {
  width: min(240px, 100%);
}
.variable-item {
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  padding: 12px;
  background: #fafafa;
}

.rule-editor-form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.variable-item {
  display: grid;
  grid-template-columns: 220px 1fr auto;
  gap: 12px;
  align-items: start;
}

.variable-key,
.variable-value {
  margin-bottom: 0;
}

.rule-docs {
  max-height: 460px;
  overflow-y: auto;
  padding-right: 4px;
}

.rule-docs h4 {
  margin: 6px 0;
  color: #303133;
}

.rule-docs pre {
  margin: 0 0 12px;
  padding: 10px;
  border-radius: 6px;
  background: #f5f7fa;
  color: #606266;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 900px) {
  .variable-item {
    grid-template-columns: 1fr;
  }
}
</style>
