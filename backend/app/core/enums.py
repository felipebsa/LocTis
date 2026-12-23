import enum

class PropertyKind(enum.Enum):
    APARTMENT = "apartment"
    HOUSE = "house"
    COMMERCIAL_UNIT = "commercial_unit"
    WAREHOUSE = "warehouse"

class PropertyStatus(enum.Enum):
    AVAILABLE = "available"
    RENTED = "rented"
    MAINTENANCE = "maintenance"
    INACTIVE = "inactive"

class ContractStatus(enum.Enum):
    ACTIVE = "active"
    PENDING = "pending"
    EXPIRED = "expired"
    TERMINATED = "terminated"

class ServiceStatus(enum.Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

# prioridade de serviços e imóveis; número para o banco ordenar
class Priority(enum.IntEnum):
    LOW = 0
    NORMAL = 1
    HIGH = 2
    URGENT = 3

class NoteEntityType(enum.Enum):
    PROPERTY = "property"
    CLIENT = "client"
    CONTRACT = "contract"
    SERVICE = "service"
