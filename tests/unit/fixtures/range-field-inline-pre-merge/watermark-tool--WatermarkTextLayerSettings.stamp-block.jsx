      {layer.templateCategory === "Stamp" && (
        <div className="grid grid-cols-2 gap-4">
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Border Thickness
            <input
              type="range"
              min="1"
              max="12"
              step="1"
              value={layer.borderWidth || 4}
              onChange={(event) =>
                onChange({ borderWidth: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Distress Level
            <input
              type="range"
              min="0"
              max="0.6"
              step="0.02"
              value={layer.distressLevel || 0}
              onChange={(event) =>
                onChange({ distressLevel: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
          <CreatorCheckbox
            checked={layer.doubleBorder || false}
            compact
            label="Double border"
            onChange={(value) => onChange({ doubleBorder: value })}
          />
          <CreatorCheckbox
            checked={layer.distressed || false}
            compact
            label="Distressed texture"
            onChange={(value) => onChange({ distressed: value })}
          />
        </div>
      )}
