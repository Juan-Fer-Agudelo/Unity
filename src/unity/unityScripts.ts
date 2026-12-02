import JSZip from 'jszip';
import { UnityPhysicsConfig } from '../game/types';

export interface UnityScriptFile {
  id: string;
  fileName: string;
  path: string;
  summary: string;
  code: string;
}

export function buildUnityScripts(physics: UnityPhysicsConfig): UnityScriptFile[] {
  const moveSpeed = physics.moveSpeed.toFixed(2);
  const jumpForce = physics.jumpForce.toFixed(2);
  const gravity = physics.gravity.toFixed(2);
  const dashImpulse = physics.dashImpulse.toFixed(2);
  const fireCooldown = physics.fireCooldown.toFixed(2);

  return [
    {
      id: 'player',
      fileName: 'PlayerController.cs',
      path: 'Assets/Scripts/Player/PlayerController.cs',
      summary:
        'Controlador de movimiento con CharacterController, doble salto, tiempo coyote, dash con invulnerabilidad y disparo direccional.',
      code: `using UnityEngine;

namespace NucleoSolaris
{
    [RequireComponent(typeof(CharacterController))]
    public class PlayerController : MonoBehaviour
    {
        [Header("Movimiento y Físicas")]
        public float moveSpeed = ${moveSpeed}f;
        public float jumpForce = ${jumpForce}f;
        public float gravity = ${gravity}f;
        public float dashImpulse = ${dashImpulse}f;
        public float dashDuration = 0.20f;
        public float dashCooldown = 1.15f;

        [Header("Combate")]
        public GameObject plasmaBoltPrefab;
        public Transform muzzlePoint;
        public float fireCooldown = ${fireCooldown}f;
        public float boltSpeed = 36f;

        [Header("Referencias")]
        public Camera mainCamera;
        public AudioSource audioSource;
        public AudioClip jumpClip;
        public AudioClip dashClip;
        public AudioClip laserClip;

        private CharacterController controller;
        private Vector3 velocity;
        private float coyoteTimer;
        private int jumpsUsed;
        private float dashTimer;
        private float dashCooldownTimer;
        private float fireTimer;
        private float invulnTimer;

        public bool IsInvulnerable => invulnTimer > 0f;
        public float DashReadyRatio => 1f - Mathf.Clamp01(dashCooldownTimer / dashCooldown);

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
            if (mainCamera == null) mainCamera = Camera.main;
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            dashCooldownTimer = Mathf.Max(0f, dashCooldownTimer - dt);
            fireTimer = Mathf.Max(0f, fireTimer - dt);
            invulnTimer = Mathf.Max(0f, invulnTimer - dt);

            HandleMovement(dt);
            HandleAiming();
            HandleActions();
        }

        private void HandleMovement(float dt)
        {
            float h = Input.GetAxisRaw("Horizontal");
            float v = Input.GetAxisRaw("Vertical");
            Vector3 moveInput = new Vector3(h, 0f, v).normalized;

            if (dashTimer > 0f)
            {
                dashTimer -= dt;
            }
            else
            {
                Vector3 desiredHoriz = moveInput * moveSpeed;
                float accel = controller.isGrounded ? 16f : 9f;
                velocity.x = Mathf.Lerp(velocity.x, desiredHoriz.x, 1f - Mathf.Exp(-accel * dt));
                velocity.z = Mathf.Lerp(velocity.z, desiredHoriz.z, 1f - Mathf.Exp(-accel * dt));
            }

            if (controller.isGrounded && velocity.y <= 0f)
            {
                velocity.y = -2f;
                coyoteTimer = 0.12f;
                jumpsUsed = 0;
            }
            else
            {
                coyoteTimer = Mathf.Max(0f, coyoteTimer - dt);
                velocity.y -= gravity * dt;
            }

            controller.Move(velocity * dt);
        }

        private void HandleAiming()
        {
            if (mainCamera == null) return;
            Ray ray = mainCamera.ScreenPointToRay(Input.mousePosition);
            Plane aimPlane = new Plane(Vector3.up, transform.position + Vector3.up * 1.2f);
            if (aimPlane.Raycast(ray, out float enter))
            {
                Vector3 hitPoint = ray.GetPoint(enter);
                Vector3 lookDir = hitPoint - transform.position;
                lookDir.y = 0f;
                if (lookDir.sqrMagnitude > 0.04f)
                {
                    Quaternion targetRot = Quaternion.LookRotation(lookDir);
                    transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, 1f - Mathf.Exp(-18f * Time.deltaTime));
                }
            }
        }

        private void HandleActions()
        {
            if (Input.GetButtonDown("Jump"))
            {
                if (controller.isGrounded || coyoteTimer > 0f)
                {
                    velocity.y = jumpForce;
                    coyoteTimer = 0f;
                    jumpsUsed = 1;
                    PlayOneShot(jumpClip);
                }
                else if (jumpsUsed < 2)
                {
                    velocity.y = jumpForce * 0.92f;
                    jumpsUsed = 2;
                    PlayOneShot(jumpClip);
                }
            }

            if ((Input.GetKeyDown(KeyCode.LeftShift) || Input.GetKeyDown(KeyCode.E)) && dashCooldownTimer <= 0f)
            {
                dashTimer = dashDuration;
                dashCooldownTimer = dashCooldown;
                invulnTimer = Mathf.Max(invulnTimer, 0.30f);

                Vector3 dashDir = new Vector3(Input.GetAxisRaw("Horizontal"), 0f, Input.GetAxisRaw("Vertical")).normalized;
                if (dashDir.sqrMagnitude < 0.01f) dashDir = transform.forward;

                velocity.x = dashDir.x * dashImpulse;
                velocity.z = dashDir.z * dashImpulse;
                velocity.y = Mathf.Max(velocity.y, 1.5f);
                PlayOneShot(dashClip);
            }

            if ((Input.GetMouseButton(0) || Input.GetKey(KeyCode.J)) && fireTimer <= 0f)
            {
                FirePlasmaBolt();
            }
        }

        private void FirePlasmaBolt()
        {
            fireTimer = fireCooldown;
            if (plasmaBoltPrefab == null || muzzlePoint == null) return;

            GameObject bolt = Instantiate(plasmaBoltPrefab, muzzlePoint.position, transform.rotation);
            if (bolt.TryGetComponent<Rigidbody>(out Rigidbody rb))
            {
                rb.linearVelocity = transform.forward * boltSpeed;
            }
            Destroy(bolt, 1.5f);
            PlayOneShot(laserClip);
        }

        private void PlayOneShot(AudioClip clip)
        {
            if (audioSource != null && clip != null)
            {
                audioSource.PlayOneShot(clip);
            }
        }
    }
}
`,
    },
    {
      id: 'enemy',
      fileName: 'EnemySentinelAI.cs',
      path: 'Assets/Scripts/Enemies/EnemySentinelAI.cs',
      summary:
        'IA de Centinelas Hostiles con dos arquetipos (Patrullero orbital a distancia y Arietador con telegrafiado de embestida).',
      code: `using UnityEngine;

namespace NucleoSolaris
{
    public enum SentinelArchetype { Patrol, Charger }

    public class EnemySentinelAI : MonoBehaviour
    {
        public SentinelArchetype archetype = SentinelArchetype.Patrol;
        public int maxHealth = 3;
        public float moveSpeed = 4.8f;
        public float preferredDistance = 9.5f;

        [Header("Combate")]
        public GameObject enemyBoltPrefab;
        public GameObject solarCoreDropPrefab;
        public float fireInterval = 2.0f;

        private Transform player;
        private int currentHealth;
        private float fireTimer;
        private float stateTimer;
        private int chargePhase; // 0: approach, 1: telegraph, 2: lunge
        private Vector3 chargeDirection;
        private Vector3 velocity;

        private void Start()
        {
            currentHealth = maxHealth;
            fireTimer = Random.Range(0.8f, fireInterval);
            GameObject playerObj = GameObject.FindGameObjectWithTag("Player");
            if (playerObj != null) player = playerObj.transform;
        }

        private void Update()
        {
            if (player == null) return;

            Vector3 toPlayer = player.position - transform.position;
            toPlayer.y = 0f;
            float dist = toPlayer.magnitude;
            Vector3 dir = dist > 0.001f ? toPlayer / dist : transform.forward;

            transform.rotation = Quaternion.LookRotation(dir);

            if (archetype == SentinelArchetype.Patrol)
            {
                UpdatePatrol(dir, dist);
            }
            else
            {
                UpdateCharger(dir, dist);
            }

            transform.position += velocity * Time.deltaTime;
        }

        private void UpdatePatrol(Vector3 dir, float dist)
        {
            Vector3 targetVel;
            if (dist > preferredDistance + 1.5f)
                targetVel = dir * moveSpeed;
            else if (dist < preferredDistance - 2.0f)
                targetVel = -dir * (moveSpeed * 0.7f);
            else
                targetVel = Vector3.Cross(Vector3.up, dir) * (moveSpeed * 0.8f);

            velocity = Vector3.Lerp(velocity, targetVel, 1f - Mathf.Exp(-6f * Time.deltaTime));

            fireTimer -= Time.deltaTime;
            if (fireTimer <= 0f && dist < 24f && enemyBoltPrefab != null)
            {
                fireTimer = fireInterval;
                Vector3 spawnPos = transform.position + Vector3.up * 1.25f;
                Vector3 aimDir = ((player.position + Vector3.up * 1.1f) - spawnPos).normalized;
                GameObject bolt = Instantiate(enemyBoltPrefab, spawnPos, Quaternion.LookRotation(aimDir));
                if (bolt.TryGetComponent<Rigidbody>(out Rigidbody rb))
                {
                    rb.linearVelocity = aimDir * 16f;
                }
                Destroy(bolt, 2.5f);
            }
        }

        private void UpdateCharger(Vector3 dir, float dist)
        {
            stateTimer -= Time.deltaTime;
            if (chargePhase == 0)
            {
                velocity = Vector3.Lerp(velocity, dir * 5.4f, 1f - Mathf.Exp(-6f * Time.deltaTime));
                if (dist < 11f && stateTimer <= 0f)
                {
                    chargePhase = 1;
                    stateTimer = 0.55f;
                    chargeDirection = dir;
                    velocity = Vector3.zero;
                }
            }
            else if (chargePhase == 1 && stateTimer <= 0f)
            {
                chargePhase = 2;
                stateTimer = 0.45f;
                velocity = chargeDirection * 22f;
            }
            else if (chargePhase == 2 && stateTimer <= 0f)
            {
                chargePhase = 0;
                stateTimer = 1.8f;
            }
        }

        public void TakeDamage(int damage)
        {
            currentHealth -= damage;
            if (currentHealth <= 0)
            {
                WaveGameManager.Instance?.NotifyEnemyDefeated();
                if (solarCoreDropPrefab != null && Random.value < 0.45f)
                {
                    Instantiate(solarCoreDropPrefab, transform.position, Quaternion.identity);
                }
                Destroy(gameObject);
            }
        }
    }
}
`,
    },
    {
      id: 'pickup',
      fileName: 'SolarCorePickup.cs',
      path: 'Assets/Scripts/Gameplay/SolarCorePickup.cs',
      summary:
        'Núcleo Solar coleccionable con rotación cardánica de anillos, flotación sinusoidal y restauración de escudo.',
      code: `using UnityEngine;

namespace NucleoSolaris
{
    public class SolarCorePickup : MonoBehaviour
    {
        public Transform crystalMesh;
        public Transform outerGimbal;
        public Transform innerGimbal;
        public int healAmount = 12;
        public int basePoints = 100;

        private float phase;
        private Vector3 crystalOrigin;

        private void Start()
        {
            phase = Random.Range(0f, Mathf.PI * 2f);
            if (crystalMesh != null) crystalOrigin = crystalMesh.localPosition;
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            if (crystalMesh != null)
            {
                crystalMesh.Rotate(Vector3.up, 105f * dt, Space.Self);
                crystalMesh.localPosition = crystalOrigin + Vector3.up * (Mathf.Sin(Time.time * 2.8f + phase) * 0.16f);
            }

            if (outerGimbal != null) outerGimbal.Rotate(new Vector3(40f, 70f, 0f) * dt);
            if (innerGimbal != null) innerGimbal.Rotate(new Vector3(0f, 0f, -85f) * dt);
        }

        private void OnTriggerEnter(Collider other)
        {
            if (!other.CompareTag("Player")) return;
            WaveGameManager.Instance?.CollectSolarCore(basePoints, healAmount);
            Destroy(gameObject);
        }
    }
}
`,
    },
    {
      id: 'manager',
      fileName: 'WaveGameManager.cs',
      path: 'Assets/Scripts/Core/WaveGameManager.cs',
      summary:
        'Gestor central de oleadas, puntuación con multiplicador de combo, integridad de escudo y progresión de partida.',
      code: `using System.Collections;
using UnityEngine;
using UnityEngine.Events;

namespace NucleoSolaris
{
    public class WaveGameManager : MonoBehaviour
    {
        public static WaveGameManager Instance { get; private set; }

        [Header("Estado de Partida")]
        public int currentWave = 1;
        public int score = 0;
        public int maxHealth = 100;
        public int currentHealth = 100;
        public int comboMultiplier = 1;
        public float comboWindow = 4.5f;

        [Header("Spawning de Oleadas")]
        public GameObject patrolPrefab;
        public GameObject chargerPrefab;
        public float spawnRadius = 15.5f;

        public UnityEvent<int, int, int> onHudChanged; // score, wave, health

        private int enemiesAlive;
        private float comboTimer;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        private void Start()
        {
            currentHealth = maxHealth;
            SpawnWave(currentWave);
        }

        private void Update()
        {
            if (comboTimer > 0f)
            {
                comboTimer -= Time.deltaTime;
                if (comboTimer <= 0f) comboMultiplier = 1;
            }
        }

        public void SpawnWave(int waveIndex)
        {
            int count = 3 + waveIndex * 2;
            enemiesAlive = count;

            for (int i = 0; i < count; i++)
            {
                float angle = (i / (float)count) * Mathf.PI * 2f;
                Vector3 pos = new Vector3(Mathf.Cos(angle), 0f, Mathf.Sin(angle)) * spawnRadius;
                bool spawnCharger = waveIndex >= 2 && i % 3 == 0;
                GameObject prefab = spawnCharger && chargerPrefab != null ? chargerPrefab : patrolPrefab;
                if (prefab != null) Instantiate(prefab, pos, Quaternion.identity);
            }

            onHudChanged?.Invoke(score, currentWave, currentHealth);
        }

        public void CollectSolarCore(int basePoints, int heal)
        {
            comboMultiplier = Mathf.Min(5, comboMultiplier + 1);
            comboTimer = comboWindow;
            score += basePoints * comboMultiplier;
            currentHealth = Mathf.Min(maxHealth, currentHealth + heal);
            onHudChanged?.Invoke(score, currentWave, currentHealth);
        }

        public void NotifyEnemyDefeated()
        {
            comboMultiplier = Mathf.Min(5, comboMultiplier + 1);
            comboTimer = comboWindow;
            score += 150 * comboMultiplier;
            enemiesAlive = Mathf.Max(0, enemiesAlive - 1);
            onHudChanged?.Invoke(score, currentWave, currentHealth);

            if (enemiesAlive == 0)
            {
                StartCoroutine(NextWaveRoutine());
            }
        }

        private IEnumerator NextWaveRoutine()
        {
            yield return new WaitForSeconds(1.4f);
            currentWave++;
            currentHealth = Mathf.Min(maxHealth, currentHealth + 20);
            SpawnWave(currentWave);
        }
    }
}
`,
    },
    {
      id: 'camera',
      fileName: 'ThirdPersonCameraFollow.cs',
      path: 'Assets/Scripts/Camera/ThirdPersonCameraFollow.cs',
      summary:
        'Cámara táctica / de persecución con amortiguación exponencial, FOV dinámico en Dash y sacudida por impacto.',
      code: `using UnityEngine;

namespace NucleoSolaris
{
    public class ThirdPersonCameraFollow : MonoBehaviour
    {
        public Transform target;
        public Vector3 tacticalOffset = new Vector3(0f, 14.5f, -16.5f);
        public float followSharpness = 7.5f;
        public float lookSharpness = 10f;

        private Camera cam;
        private Vector3 currentLookTarget;
        private float shakeIntensity;

        private void Awake()
        {
            cam = GetComponent<Camera>();
        }

        private void LateUpdate()
        {
            if (target == null) return;

            float dt = Time.deltaTime;
            Vector3 desiredPos = new Vector3(target.position.x * 0.72f, target.position.y + tacticalOffset.y, target.position.z * 0.72f + tacticalOffset.z);
            transform.position = Vector3.Lerp(transform.position, desiredPos, 1f - Mathf.Exp(-followSharpness * dt));

            Vector3 desiredLook = new Vector3(target.position.x * 0.85f, target.position.y + 1.1f, target.position.z * 0.85f);
            currentLookTarget = Vector3.Lerp(currentLookTarget, desiredLook, 1f - Mathf.Exp(-lookSharpness * dt));

            Vector3 shake = shakeIntensity > 0f ? Random.insideUnitSphere * shakeIntensity : Vector3.zero;
            shakeIntensity = Mathf.Max(0f, shakeIntensity - dt * 1.8f);

            transform.LookAt(currentLookTarget + shake);
            if (cam != null)
            {
                float targetFov = Input.GetKey(KeyCode.LeftShift) ? 60f : 54f;
                cam.fieldOfView = Mathf.Lerp(cam.fieldOfView, targetFov, 1f - Mathf.Exp(-10f * dt));
            }
        }

        public void TriggerShake(float amount)
        {
            shakeIntensity = Mathf.Max(shakeIntensity, amount);
        }
    }
}
`,
    },
  ];
}

export function buildUnityReadme(physics: UnityPhysicsConfig): string {
  return `# Núcleo Solaris — Guía de Importación en Unity (Unity 6 / 2022 LTS)

Este paquete contiene los scripts C# equivalentes al prototipo jugable en WebGL, con tus parámetros físicos actuales ya preconfigurados:
- Velocidad de movimiento: ${physics.moveSpeed.toFixed(2)} m/s
- Fuerza de salto: ${physics.jumpForce.toFixed(2)} m/s
- Gravedad: ${physics.gravity.toFixed(2)} m/s²
- Impulso de Dash: ${physics.dashImpulse.toFixed(2)} m/s
- Cadencia de disparo: ${physics.fireCooldown.toFixed(2)} s

## Pasos rápidos de montaje en Unity
1. Crea un proyecto nuevo **3D (URP)** en Unity Hub.
2. Copia la carpeta \`Assets/Scripts\` de este ZIP dentro de la carpeta \`Assets/\` de tu proyecto.
3. Crea un objeto **Player** con el componente \`CharacterController\`, asígnale la etiqueta \`Player\` y añade \`PlayerController.cs\`.
4. Crea un objeto vacío **GameManager** y añade \`WaveGameManager.cs\`.
5. Añade \`ThirdPersonCameraFollow.cs\` a la \`Main Camera\` y arrastra el Transform del jugador al campo \`Target\`.
6. Crea los prefabs de \`PlasmaBolt\`, \`EnemyPatrol\`, \`EnemyCharger\` y \`SolarCore\` (con \`SphereCollider\` en modo *Is Trigger*) y conéctalos en el Inspector.
`;
}

export async function exportUnityProjectZip(physics: UnityPhysicsConfig): Promise<void> {
  const zip = new JSZip();
  const scripts = buildUnityScripts(physics);

  scripts.forEach((script) => {
    zip.file(script.path, script.code);
  });

  zip.file('README_UNITY.md', buildUnityReadme(physics));

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'NucleoSolaris_UnityScripts.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
