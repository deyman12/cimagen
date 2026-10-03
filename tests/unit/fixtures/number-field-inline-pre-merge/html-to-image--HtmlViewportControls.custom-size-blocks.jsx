      {widthPreset === "custom" && (
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Custom width
          </label>
          <input
            type="number"
            min="320"
            max="2200"
            value={customWidth}
            onChange={(event) =>
              onCustomWidthChange(Number(event.target.value) || 1280)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}

      {heightPreset === "custom" && (
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Custom height
          </label>
          <input
            type="number"
            min="320"
            max="2400"
            value={customHeight}
            onChange={(event) =>
              onCustomHeightChange(Number(event.target.value) || 900)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}
