      <div className="grid grid-cols-2 gap-4">
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Columns
          </label>
          <input
            type="number"
            min="8"
            max="120"
            value={settings.columns}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onUpdateSetting("columns", Number(event.target.value) || 8)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Rows
          </label>
          <input
            type="number"
            min="8"
            max="120"
            value={settings.rows}
            disabled={settings.preserveAspectRatio}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onUpdateSetting("rows", Number(event.target.value) || 8)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none disabled:opacity-60"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>
