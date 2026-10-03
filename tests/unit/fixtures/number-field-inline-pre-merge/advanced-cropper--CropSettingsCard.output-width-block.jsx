        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Output Width
          </label>
          <input
            type="number"
            min="256"
            max="3000"
            value={settings.outputWidth}
            onChange={(event) =>
              onUpdateSetting("outputWidth", Number(event.target.value) || 1200)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
